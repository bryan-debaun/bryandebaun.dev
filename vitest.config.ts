import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';
import path from 'path';

/** Text files as strings, the way next.config.ts has Turbopack bundle them. */
const textFiles = {
    name: 'text-files',
    enforce: 'pre' as const,
    load(id: string) {
        return id.endsWith('.txt')
            ? `export default ${JSON.stringify(readFileSync(id, 'utf8'))}`
            : undefined;
    }
};

export default defineConfig({
    plugins: [textFiles],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src')
        }
    },
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['src/setupTests.ts'],
        // Vitest owns unit tests only. The Playwright suites have their own
        // runners/configs — exclude them so `vitest` never tries to execute a
        // Playwright spec. (Defaults like node_modules/dist are preserved.)
        exclude: [
            '**/node_modules/**',
            '**/dist/**',
            // Agent worktrees are full copies of the repo.
            '.claude/**',
            'tests/visual/**',
            'tests/integration/**',
            // The BDD features and their generated Playwright specs (#197).
            'features/**',
            '.features-gen/**'
        ]
    }
});
