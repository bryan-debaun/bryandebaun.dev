import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { Series } from '@bryandebaun/mcp-client';
import SeriesSection from '../SeriesSection';

const series: Series = {
    id: 4,
    kind: 'book',
    title: 'Dungeon Crawler Carl',
    rating: 9,
    review: 'Absurd and great.',
    ratedAt: null,
    createdAt: '',
    updatedAt: '',
};

const entries = [
    { id: 11, title: 'Dungeon Crawler Carl', seriesPosition: 1 },
    { id: 12, title: "Carl's Doomsday Scenario", seriesPosition: 2 },
    { id: 13, title: 'A novella', seriesPosition: null },
];

function renderFor(current: (typeof entries)[number]) {
    render(
        <SeriesSection
            current={current}
            series={series}
            entries={entries}
            noun="Book"
            href={(e) => `/books/${e.id}`}
            label={(e) => e.title}
        />,
    );
    return screen.getByRole('region', { name: 'Series' });
}

describe('SeriesSection (#195)', () => {
    it('places the entry and links its siblings, not itself', () => {
        const section = renderFor(entries[1]);
        expect(section).toHaveTextContent('Book 2 of Dungeon Crawler Carl');
        expect(
            within(section).getByText('Absurd and great.'),
        ).toBeInTheDocument();
        expect(
            within(section)
                .getAllByRole('link')
                .map((a) => a.getAttribute('href')),
        ).toEqual(['/books/11', '/books/13']);
        expect(
            within(section).getByText("Carl's Doomsday Scenario"),
        ).toHaveAttribute('aria-current', 'page');
    });

    it('says "part of" for an entry without a position', () => {
        expect(renderFor(entries[2])).toHaveTextContent(
            'Part of Dungeon Crawler Carl',
        );
    });
});
