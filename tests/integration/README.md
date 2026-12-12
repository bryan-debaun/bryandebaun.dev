# Integration / E2E suite

End-to-end specs that exercise real request flows through the Next.js app:
admin auth (`requireAdmin`) and Books CRUD via the `/api/admin/*` routes, which
proxy writes to the **live production MCP server**. Added for
[issue #84](https://github.com/bryan-debaun/bryandebaun.dev/issues/84).

This is **separate** from the visual/a11y Playwright suite (`tests/visual/`,
`playwright.config.ts`). Each suite has its own config and file-naming
convention so they never pick up each other's files:

| Suite       | Config                              | testDir            | match               |
| ----------- | ----------------------------------- | ------------------ | ------------------- |
| Visual/a11y | `playwright.config.ts`              | `tests/visual`     | `**/*.playwright.ts`|
| Integration | `playwright.integration.config.ts`  | `tests/integration`| `**/*.spec.ts`      |

Vitest (`pnpm test`) excludes both directories.

## Running

```bash
# 1. Build once, so the webServer can `pnpm start` a production server.
pnpm build

# 2. Run the suite. If nothing is listening on the baseURL, the config starts
#    `pnpm start` for you (reuseExistingServer: true reuses a dev server if you
#    already have one running).
pnpm test:integration
```

Credentials are read from the gitignored `.env.local` (loaded by the config via
Node 24's `process.loadEnvFile`). Required keys:

- `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` — `app_metadata.role=admin` (passes `requireAdmin`)
- `E2E_USER_EMAIL` / `E2E_USER_PASSWORD` — confirmed non-admin (for 403 tests)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `MCP_BASE_URL`, `MCP_API_KEY`
- `NEXT_PUBLIC_SITE_URL` (optional; defaults to `http://localhost:3000`)

If required keys are missing the specs **skip** rather than fail — so forks and
contributors without secrets aren't blocked.

CI is stricter. `.github/workflows/integration.yml` skips (with a warning)
only where GitHub withholds Actions secrets: fork PRs and Dependabot. On any
other run, a missing secret **fails** the job and names the key, so the suite
can't silently stop running. The secrets it needs are the keys above plus
`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, under
Settings → Secrets and variables → **Actions**.

## Specs

- **`admin-books.crud.spec.ts`** — admin create → read (get + list) → update →
  delete → assert-gone, against the live MCP. Namespaced + torn down.
- **`mcp-auth-probe.spec.ts`** — diagnostic: hits the MCP server's
  `POST /api/books` directly with three auth shapes and logs whether the server
  trusts the Supabase admin JWT for writes (the #84 server-side blocker). Folds
  in the retired `agent-artifacts/probe-mcp-admin-auth.ts`.

## Features (Gherkin)

`features/*.feature` at the repo root state the guard contract as Gherkin
(issue #197) and run under this same config through
[playwright-bdd](https://github.com/vitalets/playwright-bdd): `bddgen` compiles
them into `.features-gen/` (gitignored) and a second project, `bdd`, runs the
result with the same server, timeouts and secrets gate as the specs. The steps
in `features/steps/` bind to the `anonRequest` / `userRequest` / `adminRequest` fixtures above,
so a feature is a spec written for a reader who is not a developer.
The guard contract lives **only** in the features; the old
`auth-negative.spec.ts` it replaced is gone.

```bash
pnpm test:bdd           # generate + run only the feature project
pnpm test:integration   # generate + run everything (CI does this)
```

- **`admin-guard.feature`** — every method of every `/api/admin` route:
  anonymous → 401, non-admin → 403, and an admin gets past the guard on the
  read-only GETs (otherwise a guard that refused everyone would pass).
- **`admin-pages.feature`** — every `/admin` page redirects an anonymous
  visitor to `/login` and a non-admin to `/`; an admin gets the dashboard;
  `/resume/full` is a 404 for anyone who isn't an admin.
- **`access-boundaries.feature`** — the guards outside `/api/admin`:
  `/api/auth/me` for all three callers, anonymous résumé requests, résumé
  downloads without a valid signed link, and revalidation without the secret.
  The config gives the server it starts a throwaway `REVALIDATE_SECRET` so
  that last one sees 401, not 503; a dev server you started yourself and that
  gets reused needs one in its own env.

None of the features write anything, so they must always pass.
`src/app/__tests__/bdd-coverage.test.ts` (plain vitest, runs everywhere)
fails if an admin route, method or page exists without a row in the
admin-guard / admin-pages tables, or a row points at something that's gone.

A behaviour is not "enforced" until it appears in a feature file, so a new
guard rule gets a scenario. The official Cucumber VS Code extension is
recommended and pointed at the glue by `.vscode/settings.json`.

## Safety model — why this can write to prod

Writes go to the **real** MCP server (no staging backend exists). Three layers
keep production clean:

1. **Run-unique namespacing.** Every record this suite creates is titled
   `[e2e-<runId>]` where `runId` is a per-run timestamp + random suffix. Test
   data is always visually distinguishable and attributable to a run.
2. **Guaranteed teardown.** A `TestData` tracker registers every created id and
   `cleanup()` deletes them in `afterAll` — even when a test fails. The CRUD
   spec also untracks records it deletes itself so cleanup never double-deletes.
3. **Pre-run sweeper.** `sweepLeftovers()` runs before the CRUD spec and reaps
   any `[e2e-` books left behind by a crashed prior run.

### Books-only by design

The website exposes admin **create/update/delete for books**, but only
**create** for authors (`POST /api/admin/authors`; there is no admin author
update/delete route). Because authors can't be deleted through the site, the
suite **never creates authors** — every record it makes must be tearable-down so
we never orphan data. There is therefore no `admin-authors.crud.spec.ts`. If an
admin author delete route is added later, mirror `admin-books.crud.spec.ts`.

## CI

`.github/workflows/integration.yml` runs on `workflow_dispatch` and PRs. A
preflight step checks for the required secrets and **skips the whole job** when
they're absent (forks), so it never fails for lack of credentials. When secrets
are present it builds, starts the server, and runs `pnpm test:integration`,
uploading the Playwright report/traces as an artifact.
