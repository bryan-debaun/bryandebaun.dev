import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Constellation from '../projects/Constellation';
import { LINKS, STARS } from '../projects/stars';

const detail = () => screen.getByRole('region', { name: 'Selected project' });
const star = (name: string) =>
    within(screen.getByRole('group', { name: 'Project map' })).getByRole(
        'button',
        { name },
    );

describe('Constellation', () => {
    it('draws one button per star and shows the first one', () => {
        render(<Constellation />);
        for (const s of STARS) expect(star(s.name)).toBeTruthy();
        expect(star('BryanDeBaun.dev').getAttribute('aria-pressed')).toBe(
            'true',
        );
        expect(
            within(detail()).getByRole('heading', { name: 'BryanDeBaun.dev' }),
        ).toBeTruthy();
    });

    it('switches the detail panel on click and on keyboard focus', () => {
        render(<Constellation />);
        fireEvent.click(star('BAD MCP Server'));
        expect(
            within(detail()).getByRole('heading', { name: 'BAD MCP Server' }),
        ).toBeTruthy();
        expect(star('BAD MCP Server').getAttribute('aria-pressed')).toBe(
            'true',
        );

        fireEvent.focus(star('BryanDeBaun.dev'));
        expect(
            within(detail()).getByRole('heading', { name: 'BryanDeBaun.dev' }),
        ).toBeTruthy();
    });

    it('names each connection in the panel, and following it moves there', () => {
        render(<Constellation />);
        expect(within(detail()).getByText(/Gets its data from/)).toBeTruthy();
        fireEvent.click(
            within(detail()).getByRole('button', { name: 'BAD MCP Server' }),
        );
        expect(within(detail()).getByText(/Serves data to/)).toBeTruthy();
        expect(
            within(detail()).getByRole('link', { name: /View on GitHub/ }),
        ).toHaveProperty('href', 'https://github.com/bryan-debaun/mcp-server');
    });

    it('only links stars that exist', () => {
        const ids = new Set(STARS.map((s) => s.id));
        for (const l of LINKS) {
            expect(ids.has(l.from)).toBe(true);
            expect(ids.has(l.to)).toBe(true);
        }
    });
});
