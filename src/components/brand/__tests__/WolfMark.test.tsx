import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import WolfMark from '../WolfMark';
import {
    WOLF_DETAILS,
    WOLF_EAR,
    WOLF_EYE,
    WOLF_OMEGA,
    WOLF_SILHOUETTE,
} from '../wolf-paths';

const paths = (container: HTMLElement) =>
    [...container.querySelectorAll('path')].map((p) => ({
        d: p.getAttribute('d'),
        className: p.getAttribute('class') ?? '',
    }));

describe('WolfMark', () => {
    it('draws the silhouette and the details as one path when idle', () => {
        const { container } = render(<WolfMark />);
        const drawn = paths(container);
        expect(drawn).toHaveLength(2);
        expect(drawn[1].d).toBe(WOLF_DETAILS);
        expect(
            container.querySelector('svg')?.getAttribute('class'),
        ).not.toMatch(/wolf-busy/);
    });

    it('splits out the ear and eye to animate them when busy', () => {
        const { container } = render(<WolfMark busy />);
        const svg = container.querySelector('svg');
        expect(svg?.getAttribute('class')).toMatch(/wolf-busy/);
        const drawn = paths(container);
        expect(drawn.find((p) => p.className.includes('wolf-ear'))?.d).toBe(
            WOLF_EAR,
        );
        expect(drawn.find((p) => p.className.includes('wolf-eye'))?.d).toBe(
            WOLF_EYE,
        );
        expect(drawn.some((p) => p.d === WOLF_OMEGA)).toBe(true);
        // Only the Ω is cut out, so a blink shows the head beneath the eye.
        expect(drawn[0].d).toBe(`${WOLF_SILHOUETTE} ${WOLF_OMEGA}`);
    });

    it('splits the details without losing any of them', () => {
        expect([WOLF_EAR, WOLF_EYE, WOLF_OMEGA].join(' ')).toBe(WOLF_DETAILS);
    });
});
