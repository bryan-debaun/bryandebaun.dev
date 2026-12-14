import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BookWithAuthors, Series } from '@bryandebaun/mcp-client';
import { ItemStatus } from '@/lib/types';
import { resetUrl } from '@/test-utils/navigation';

const push = vi.fn();
vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push }),
}));

import { BooksTable } from '../books';

/** #195: series rows, sort and paging in the public library. */

const book = (
    id: number,
    title: string,
    over: Partial<BookWithAuthors> = {},
): BookWithAuthors => ({
    id,
    title,
    status: ItemStatus.NOT_STARTED,
    createdAt: `2026-01-01T00:00:${String(id % 60).padStart(2, '0')}Z`,
    updatedAt: '',
    authors: [],
    ...over,
});

const dcc: Series = {
    id: 4,
    kind: 'book',
    title: 'Dungeon Crawler Carl',
    rating: 9,
    review: null,
    ratedAt: null,
    createdAt: '',
    updatedAt: '',
};

const carl = [
    book(11, 'Dungeon Crawler Carl', {
        seriesId: 4,
        seriesPosition: 1,
        status: ItemStatus.COMPLETED,
        authors: [{ id: 6, name: 'Matt Dinniman' }],
    }),
    book(12, "Carl's Doomsday Scenario", {
        seriesId: 4,
        seriesPosition: 2,
        authors: [{ id: 6, name: 'Matt Dinniman' }],
    }),
];

function renderTable(books: BookWithAuthors[], series?: Series[]) {
    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={qc}>
            <BooksTable books={books} series={series} />
        </QueryClientProvider>,
    );
}

/** Entry rows are announced as links, so find body rows by element. */
const bodyRows = () => [
    ...document.querySelectorAll<HTMLElement>('tbody > tr'),
];

const rowTitles = () =>
    bodyRows().map(
        (r) =>
            within(r).queryByRole('button', { expanded: false })?.textContent ??
            within(r).queryByRole('button', { expanded: true })?.textContent ??
            within(r).getAllByRole('link')[0].textContent,
    );

beforeEach(() => {
    resetUrl('/media');
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('{}', { status: 500 })),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    resetUrl('/');
});

describe('series rows', () => {
    it('shows a series once, with its summary, rating and shared author', () => {
        renderTable([...carl, book(1, 'Standalone')], [dcc]);
        expect(bodyRows()).toHaveLength(2);
        const row = bodyRows().find((r) =>
            within(r).queryByText('Dungeon Crawler Carl'),
        );
        expect(row).toBeDefined();
        const cells = within(row!);
        expect(
            cells.getByText('Series · 2 books, 1 finished'),
        ).toBeInTheDocument();
        expect(cells.getByText('9')).toBeInTheDocument();
        expect(cells.getByText('In progress')).toBeInTheDocument();
        expect(
            cells.getAllByRole('link', { name: 'Matt Dinniman' }),
        ).toHaveLength(1);
    });

    it('is not itself a link; it expands to its entries, in order, as links', () => {
        renderTable([carl[1], carl[0]], [dcc]);
        const [row] = bodyRows();
        expect(row).not.toHaveAttribute('role', 'link');

        const toggle = within(row).getByRole('button', {
            name: /Dungeon Crawler Carl/,
        });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(window.location.search).toBe('?open=4');

        const list = within(row).getByRole('list');
        expect(
            within(list)
                .getAllByRole('link')
                .map((a) => [a.textContent, a.getAttribute('href')]),
        ).toEqual([
            ['Dungeon Crawler Carl', '/books/11'],
            ["Carl's Doomsday Scenario", '/books/12'],
        ]);
        expect(push).not.toHaveBeenCalled();
    });

    it('comes back expanded from the URL', () => {
        resetUrl('/media?open=4');
        renderTable(carl, [dcc]);
        expect(
            screen.getByRole('button', { name: /Dungeon Crawler Carl/ }),
        ).toHaveAttribute('aria-expanded', 'true');
    });

    it('lists every entry on its own without series (the admin view, or series failing to load)', () => {
        renderTable(carl);
        expect(rowTitles()).toEqual([
            "Carl's Doomsday Scenario",
            'Dungeon Crawler Carl',
        ]);
    });
});

describe('sorting', () => {
    const books = [
        book(1, 'The Way of Kings', { rating: 10, publishedAt: '2010-08-31' }),
        book(2, 'Alien Clay', { publishedAt: '2024-01-01' }),
        book(3, 'Mistborn', { rating: 7, publishedAt: '2006-07-17' }),
    ];

    it('starts with the newest additions first', () => {
        renderTable(books, []);
        expect(rowTitles()).toEqual([
            'Mistborn',
            'Alien Clay',
            'The Way of Kings',
        ]);
    });

    it('re-sorts from the menu and keeps the choice in the URL', () => {
        renderTable(books, []);
        const menu = screen.getByRole('combobox', { name: 'Sort' });

        fireEvent.change(menu, { target: { value: 'title-asc' } });
        expect(rowTitles()).toEqual([
            'Alien Clay',
            'Mistborn',
            'The Way of Kings',
        ]);
        expect(window.location.search).toBe('?sort=title-asc');

        fireEvent.change(menu, { target: { value: 'rating-desc' } });
        expect(rowTitles()).toEqual([
            'The Way of Kings',
            'Mistborn',
            'Alien Clay',
        ]);

        fireEvent.change(menu, { target: { value: 'added-desc' } });
        expect(window.location.search).toBe('');
    });

    it('offers the kind’s own date', () => {
        renderTable(books, []);
        expect(
            screen.getByRole('option', { name: 'Published, oldest' }),
        ).toBeInTheDocument();
    });

    it('reads the sort from the URL', () => {
        resetUrl('/media?sort=date-asc');
        renderTable(books, []);
        expect(rowTitles()).toEqual([
            'Mistborn',
            'The Way of Kings',
            'Alien Clay',
        ]);
    });
});

describe('paging', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
        book(i + 1, `Book ${String(i + 1).padStart(2, '0')}`),
    );

    it('shows 25 rows a page, with every entry reachable (no 50 cap)', () => {
        resetUrl('/media?sort=title-asc');
        renderTable(many, []);
        expect(bodyRows()).toHaveLength(25);
        expect(screen.getByText('60 books')).toBeInTheDocument();

        const pager = screen.getByRole('navigation', {
            name: 'Pages of books',
        });
        fireEvent.click(within(pager).getByRole('link', { name: 'Page 3' }));
        expect(window.location.search).toBe('?sort=title-asc&page=3');
        expect(rowTitles()).toEqual(
            Array.from({ length: 10 }, (_, i) => `Book ${51 + i}`),
        );
        expect(
            within(pager).getByRole('link', { name: 'Page 3' }),
        ).toHaveAttribute('aria-current', 'page');
    });

    it('gives each page a real href and leaves modified clicks to the browser', () => {
        renderTable(many, []);
        const page2 = within(
            screen.getByRole('navigation', { name: 'Pages of books' }),
        ).getByRole('link', { name: 'Page 2' });
        expect(page2).toHaveAttribute('href', '?page=2');
        fireEvent.click(page2, { ctrlKey: true });
        expect(window.location.search).toBe('');
    });

    it('starts a new sort from the first page', () => {
        resetUrl('/media?page=2');
        renderTable(many, []);
        fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), {
            target: { value: 'title-desc' },
        });
        expect(window.location.search).toBe('?sort=title-desc');
        expect(rowTitles()[0]).toBe('Book 60');
    });

    it('keeps an out-of-range page within the list', () => {
        resetUrl('/media?page=99');
        renderTable(many, []);
        expect(bodyRows()).toHaveLength(10);
    });

    it('has no pager for a single page', () => {
        renderTable(many.slice(0, 5), []);
        expect(
            screen.queryByRole('navigation', { name: 'Pages of books' }),
        ).toBeNull();
    });
});
