import { describe, expect, it } from 'vitest';
import { composePicture, drawWords, spellWords, type Style } from '../draw';

const RIVER = { ipa: 'ri3fœr' };
/** Has no tone, so no moon above it. */
const THE = { ipa: 'θə' };
const INK: Style = { tones: true, hue: null, finish: { glow: 0, pearl: 0 } };

const viewBox = (svg: string) =>
    (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '').split(' ').map(Number);

describe('spellWords', () => {
    it('drops the tone marks along with the tones', () => {
        expect(spellWords([RIVER], true)).toEqual(['Rīför']);
        expect(spellWords([RIVER], false)).toEqual(['Riför']);
    });
});

describe('drawWords', () => {
    it('draws in the text color until it has a hue', () => {
        const [ink] = drawWords([RIVER], INK);
        const [color] = drawWords([RIVER], { ...INK, hue: 205 });
        expect(ink.svg).toContain('currentColor');
        expect(ink.svg).not.toContain('linearGradient');
        expect(color.svg).toContain('linearGradient');
    });

    it('gives every word the same top and bottom, so their lines match up', () => {
        const [river, the] = drawWords([RIVER, THE], INK).map(({ svg }) =>
            viewBox(svg),
        );
        expect(the[1]).toBe(river[1]);
        expect(the[3]).toBe(river[3]);
    });

    it('draws nothing for no words', () => {
        expect(drawWords([], INK)).toEqual([]);
    });
});

describe('composePicture', () => {
    const colors = { ink: 'rgb(1, 2, 3)', background: 'rgb(4, 5, 6)' };

    it('puts the words in one valid SVG on the background', () => {
        const picture = composePicture(drawWords([RIVER, THE], INK), colors);
        const doc = new DOMParser().parseFromString(
            picture.svg,
            'image/svg+xml',
        );
        expect(doc.querySelector('parsererror')).toBeNull();
        expect(doc.documentElement.getAttribute('color')).toBe(colors.ink);
        expect(doc.querySelector('rect')?.getAttribute('fill')).toBe(
            colors.background,
        );
        expect(
            doc.documentElement.querySelectorAll(':scope > svg'),
        ).toHaveLength(2);
    });

    it('wraps a long text into lines', () => {
        const one = composePicture(drawWords([RIVER], INK), colors);
        const many = composePicture(
            drawWords(Array(12).fill(RIVER), INK),
            colors,
        );
        expect(many.width).toBeLessThanOrEqual(1064);
        expect(many.height).toBeGreaterThan(2 * one.height);
    });
});
