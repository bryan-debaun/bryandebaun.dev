import { test, expect } from '@playwright/test';

// Small smoke test to verify the site font (Geist, #69) loads in the runner.
// This fails fast and gives a clearer error when the font isn't available.

test('fonts: Geist available (smoke)', async ({ page }) => {
    await page.goto('/');
    // Wait for fonts.ready if available
    await page.evaluate(async () => {
        const doc = document as Document & { fonts?: FontFaceSet };
        if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
    });
    // Best-effort check for Geist on the page
    const meta = await page.evaluate(() => {
        const doc = document as Document & { fonts?: FontFaceSet };
        const fontsStatus = doc.fonts?.status ?? 'unsupported';
        const bodyFont = window.getComputedStyle(document.body).fontFamily;
        const hasGeist = !!(doc.fonts && typeof doc.fonts.check === 'function' && doc.fonts.check('1em Geist'));
        return { fontsStatus, bodyFont, hasGeist };
    });

    // Helpful failure message
    expect(meta.hasGeist, `Geist font not available in runner. fontsStatus=${meta.fontsStatus}, bodyFont=${meta.bodyFont}`).toBe(true);
});