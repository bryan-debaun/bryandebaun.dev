import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * One visual and one a11y check per story and theme (#62), from the static
 * build's index. A story tagged `no-visual` is skipped (for one that can't
 * render the same twice); everything else is covered without a list to keep.
 */
type Entry = { id: string; type: string; tags?: string[] };

const indexFile = path.join(process.cwd(), 'storybook-static', 'index.json');
if (!fs.existsSync(indexFile)) {
    throw new Error('No Storybook build: run `pnpm storybook:build` first.');
}
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8')) as {
    entries: Record<string, Entry>;
};
const stories = Object.values(index.entries).filter(
    (e) => e.type === 'story' && !e.tags?.includes('no-visual'),
);

for (const story of stories) {
    for (const theme of ['light', 'dark'] as const) {
        test(`${story.id} (${theme})`, async ({ page }) => {
            await page.goto(
                `/iframe.html?id=${story.id}&viewMode=story&globals=theme:${theme}`,
            );
            const root = page.locator('#storybook-root');
            // A child, not text: some stories render only an SVG.
            await expect(root.locator(':scope > *').first()).toBeVisible();
            await expect(page.locator('html')).toHaveClass(
                new RegExp(`\\b${theme}\\b`),
            );
            await page.evaluate(() => document.fonts.ready);

            await expect(root).toHaveScreenshot(`${story.id}--${theme}.png`);

            const { violations } = await new AxeBuilder({ page })
                .include('#storybook-root')
                .analyze();
            expect(
                violations.map((v) => `${v.id}: ${v.help}`),
                'axe violations',
            ).toEqual([]);
        });
    }
}
