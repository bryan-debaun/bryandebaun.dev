import { defineConfig, devices } from '@playwright/test';

// Component-level visual and a11y tests (#62): every story in the static
// Storybook build (`pnpm storybook:build`), in light and dark. Baselines are
// rendered in the Playwright Docker image, the same one CI runs in, so they
// only match there: `pnpm storybook:baselines` regenerates them (Docker).
const PORT = 6007;

export default defineConfig({
    testDir: 'tests/components',
    testMatch: '**/*.playwright.ts',
    snapshotPathTemplate: 'tests/components/__screenshots__/{arg}{ext}',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    expect: {
        toHaveScreenshot: {
            animations: 'disabled',
            caret: 'hide',
            // Same renderer, same fonts: only real changes should differ.
            maxDiffPixelRatio: 0.001,
        },
    },
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
    },
    projects: [
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1024, height: 768 },
            },
        },
    ],
    webServer: {
        command: `pnpm exec vite preview --outDir storybook-static --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: `http://127.0.0.1:${PORT}/index.json`,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
    },
});
