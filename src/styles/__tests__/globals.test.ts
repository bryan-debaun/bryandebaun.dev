import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
    path.resolve(process.cwd(), 'src', 'app', 'globals.css'),
    'utf8',
);

/** The body of the first `selector { ... }` block (no nested braces). */
function block(selector: string): string {
    const start = css.indexOf(`${selector} {`);
    expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
    const open = css.indexOf('{', start);
    return css.slice(open + 1, css.indexOf('}', open));
}

/** Custom properties declared in a block, e.g. `--background`. */
function declared(body: string): Set<string> {
    return new Set([...body.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]));
}

describe('global styles (#69)', () => {
    const light = declared(block(':root'));
    const dark = declared(block('html.dark'));

    it('defines every semantic colour token for both themes', () => {
        const themed = [...light].filter(
            (t) => !['--radius', '--header-height'].includes(t),
        );
        expect(themed.length).toBeGreaterThan(10);
        for (const token of themed) {
            expect(dark, `html.dark sets ${token}`).toContain(token);
        }
    });

    it('only hands Tailwind tokens that exist', () => {
        const theme = block('@theme inline');
        const referenced = [...theme.matchAll(/var\((--[\w-]+)\)/g)]
            .map((m) => m[1])
            .filter((t) => !t.startsWith('--font-geist'));
        for (const token of referenced) {
            expect(light, `:root defines ${token}`).toContain(token);
        }
    });

    it('keeps !important to print and reduced-motion overrides', () => {
        // Strip the two blocks where !important is deliberate, then look again.
        const rest = css
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/@media print \{[\s\S]*$/, '')
            .replace(
                /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/,
                '',
            );
        expect(rest).not.toContain('!important');
    });

    it('loads the typography plugin from CSS (Tailwind v4)', () => {
        expect(css).toContain('@plugin "@tailwindcss/typography"');
    });

    it('no longer forces headings to uppercase or centre', () => {
        const base = css.slice(css.indexOf('@layer base'));
        const headings = base.slice(base.indexOf('h1,'), base.indexOf('a {'));
        expect(headings).not.toContain('text-transform');
        expect(headings).not.toContain('text-align');
    });
});
