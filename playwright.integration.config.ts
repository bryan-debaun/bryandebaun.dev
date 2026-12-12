import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

/**
 * Integration / E2E test config (issue #84).
 *
 * Kept deliberately SEPARATE from the visual suite (`playwright.config.ts`,
 * testDir `tests/visual`, testMatch `**\/*.playwright.ts`). This config owns
 * `tests/integration` with the `**\/*.spec.ts` naming convention so the two
 * suites never pick up each other's files.
 *
 * These specs exercise real request flows: the Next.js auth + `/api/admin/*`
 * routes, which proxy writes to the LIVE production MCP server. Safety comes
 * from run-unique namespacing (`[e2e-<runId>]`) plus guaranteed teardown — see
 * tests/integration/README.md.
 */

// Node 24 ships `process.loadEnvFile`; load `.env.local` (gitignored) so the
// E2E credentials + MCP config are available without an extra dotenv dep. Env
// vars already present in the process (e.g. CI secrets) win — loadEnvFile does
// not overwrite existing keys.
const envLocal = path.resolve(__dirname, '.env.local');
if (existsSync(envLocal)) {
    process.loadEnvFile(envLocal);
}

// /api/revalidate answers 503 when no secret is configured, which would hide
// the 401 the access-boundaries feature asserts. The server this config starts
// inherits process.env, so give it a throwaway secret unless one is set. (A
// server you started yourself and that's reused here keeps its own env.)
process.env.REVALIDATE_SECRET ||= 'e2e-only-revalidate-secret';

const baseURL =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/u, '') ||
    'http://localhost:3000';

// The BDD contract (issue #197): Gherkin features under `features/` compile
// into Playwright tests in `.features-gen/` (gitignored; `bddgen` writes it
// before every run). The steps bind to the same auth fixtures the specs use,
// so a feature runs under this config's server, timeouts and secrets gate.
const bddTestDir = defineBddConfig({
    features: 'features/**/*.feature',
    steps: 'features/steps/**/*.ts',
    outputDir: '.features-gen',
});

export default defineConfig({
    testDir: 'tests/integration',
    testMatch: '**/*.spec.ts',
    // Writes hit the prod MCP on Render's free tier, which can cold-start.
    // Give each test generous headroom; per-request timeouts are tuned in the
    // helpers/fixtures.
    timeout: 120_000,
    // CRUD specs share the prod backend; run serially to keep teardown
    // reasoning simple and avoid cross-test interference on the live data.
    workers: 1,
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: 0,
    reporter: process.env.CI ? [['github'], ['list']] : [['list']],
    use: {
        baseURL,
        trace: 'retain-on-failure',
    },
    projects: [
        {
            name: 'chromium',
            // API-only specs need no browser binary, but a single chromium
            // project keeps parity with the visual suite and allows future
            // UI-driven specs.
            use: {},
        },
        {
            name: 'bdd',
            testDir: bddTestDir,
            // Generated files are JavaScript; the top-level `*.spec.ts` match
            // would skip them.
            testMatch: '**/*.spec.js',
            use: {},
        },
    ],
    // Start the app only if one isn't already listening on baseURL. Prefer a
    // prebuilt production server (`pnpm start`) — run `pnpm build` first. If you
    // are iterating locally with `pnpm dev` already running, this reuses it.
    webServer: {
        command: 'pnpm start',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
        stdout: 'pipe',
        stderr: 'pipe',
    },
});
