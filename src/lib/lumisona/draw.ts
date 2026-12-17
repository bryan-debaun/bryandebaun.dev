import { type Finish, createPen, drawName, spell } from '@bryandebaun/lumisona';

/** How a text is drawn. */
export interface Style {
    tones: boolean;
    /** Base hue, 0 to 359, or null for plain ink. */
    hue: number | null;
    finish: Finish;
}

/** One word as SVG, with the size it was drawn at. */
export interface Drawing {
    svg: string;
    width: number;
    height: number;
}

const pen = createPen({ brush: true });

/** A word's sounds with or without its tones, which are the digits. */
export const withTones = (ipa: string, tones: boolean): string =>
    tones ? ipa : ipa.replace(/[1-5]/g, '');

/** The romanized spelling of each word, which is also what the font reads. */
export const spellWords = (
    words: readonly { ipa: string }[],
    tones: boolean,
): string[] => words.map(({ ipa }) => spell(withTones(ipa, tones)));

/**
 * Draws each word. They all get the same top and bottom edge, so that side by
 * side their spines line up whether or not a word has tone moons.
 */
export function drawWords(
    words: readonly { ipa: string }[],
    { tones, hue, finish }: Style,
): Drawing[] {
    const drawn = words.map(({ ipa }) => {
        const svg = drawName(
            withTones(ipa, tones),
            pen,
            hue === null ? {} : { baseHue: hue, finish },
        );
        const [left, top, width, height] = (
            /viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 0 0'
        )
            .split(' ')
            .map(Number);
        return { svg, left, top, width, bottom: top + height };
    });
    const top = Math.min(...drawn.map((d) => d.top));
    const height = Math.max(...drawn.map((d) => d.bottom)) - top;
    return drawn.map(({ svg, left, width }) => ({
        svg: svg.replace(
            /viewBox="[^"]+"/,
            `viewBox="${left} ${top} ${width} ${height}"`,
        ),
        width,
        height,
    }));
}

const GAP = 24;
const MARGIN = 32;
/** The width a picture's lines wrap at, unless one word is longer. */
const LINE = 1000;

/** All the words in one SVG picture, wrapped into lines on a background. */
export function composePicture(
    drawings: readonly Drawing[],
    colors: { ink: string; background: string },
): Drawing {
    let x = 0;
    let y = 0;
    let width = 0;
    const height = drawings[0]?.height ?? 0;
    const placed = drawings.map((drawing) => {
        if (x > 0 && x + drawing.width > LINE) {
            x = 0;
            y += height + GAP;
        }
        const at = `x="${MARGIN + x}" y="${MARGIN + y}" width="${drawing.width}" height="${drawing.height}"`;
        x += drawing.width + GAP;
        width = Math.max(width, x - GAP);
        return drawing.svg.replace('<svg ', `<svg ${at} `);
    });
    const size = {
        width: width + 2 * MARGIN,
        height: y + height + 2 * MARGIN,
    };
    return {
        ...size,
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${size.width} ${size.height}" color="${colors.ink}"><rect width="100%" height="100%" fill="${colors.background}"/>${placed.join('')}</svg>`,
    };
}
