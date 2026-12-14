import { describe, expect, it } from 'vitest';
import type { Series } from '@bryandebaun/mcp-client';
import {
    DEFAULT_SORT,
    entryRows,
    formatSort,
    groupRows,
    pageCount,
    pageLinks,
    pageOf,
    parsePage,
    parseSort,
    seriesProgress,
    seriesStatus,
    sortRows,
    sortTitle,
    type LibraryRow,
} from '@/lib/catalog/library';

type Book = {
    id: number;
    title: string;
    publishedAt?: string;
    rating?: number | null;
    status?: string;
    createdAt?: string;
    seriesId?: number | null;
    seriesPosition?: number | null;
};

const facts = {
    label: (b: Book) => b.title,
    date: (b: Book) => b.publishedAt,
};

const series = (id: number, title: string, rating: number | null = null) =>
    ({
        id,
        kind: 'book',
        title,
        rating,
        review: null,
        ratedAt: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
    }) as Series;

const book = (id: number, title: string, extra: Partial<Book> = {}): Book => ({
    id,
    title,
    status: 'NOT_STARTED',
    createdAt: `2026-01-${String(id).padStart(2, '0')}T00:00:00Z`,
    ...extra,
});

const labels = (rows: LibraryRow<Book>[]) =>
    rows.map((r) =>
        r.type === 'series'
            ? `${r.series.title}[${r.entries.map((e) => e.title).join(',')}]`
            : r.item.title,
    );

describe('groupRows', () => {
    const dcc = series(4, 'Dungeon Crawler Carl');

    it('gathers a series into one row, in position order, where its first entry was', () => {
        const items = [
            book(3, 'Book 3', { seriesId: 4, seriesPosition: 3 }),
            book(9, 'Standalone'),
            book(1, 'Book 1', { seriesId: 4, seriesPosition: 1 }),
            book(2, 'Book 2', { seriesId: 4, seriesPosition: 2 }),
        ];
        expect(labels(groupRows(items, [dcc], facts))).toEqual([
            'Dungeon Crawler Carl[Book 1,Book 2,Book 3]',
            'Standalone',
        ]);
    });

    it('puts unplaced entries last in a series, by date', () => {
        const items = [
            book(1, 'Novella', {
                seriesId: 4,
                publishedAt: '2022-01-01',
            }),
            book(2, 'Main 1', { seriesId: 4, seriesPosition: 1 }),
            book(3, 'Early novella', {
                seriesId: 4,
                publishedAt: '2021-01-01',
            }),
        ];
        expect(labels(groupRows(items, [dcc], facts))).toEqual([
            'Dungeon Crawler Carl[Main 1,Early novella,Novella]',
        ]);
    });

    it('keeps an entry whose series did not load as a row of its own', () => {
        const items = [book(1, 'Orphan', { seriesId: 99, seriesPosition: 1 })];
        expect(labels(groupRows(items, [dcc], facts))).toEqual(['Orphan']);
    });

    it('leaves every entry alone in the admin view', () => {
        const items = [book(1, 'A', { seriesId: 4 }), book(2, 'B')];
        expect(entryRows(items).map((r) => r.type)).toEqual(['entry', 'entry']);
    });
});

describe('sortRows', () => {
    const matrix = series(5, 'The Matrix', 8);
    const rows = groupRows(
        [
            book(1, 'Blade Runner', {
                publishedAt: '1982-06-25',
                rating: 9,
            }),
            book(2, 'The Matrix', {
                seriesId: 5,
                seriesPosition: 1,
                publishedAt: '1999-03-31',
                rating: 10,
            }),
            book(3, 'The Matrix Reloaded', {
                seriesId: 5,
                seriesPosition: 2,
                publishedAt: '2003-05-15',
            }),
            book(4, 'Alien'),
            book(5, 'Dune', { publishedAt: '2021-10-22', rating: 7 }),
        ],
        [matrix],
        facts,
    );
    const titles = (r: LibraryRow<Book>[]) =>
        r.map((x) => (x.type === 'series' ? x.series.title : x.item.title));

    it('sorts titles as a shelf does, ignoring a leading "The"', () => {
        expect(
            titles(sortRows(rows, { key: 'title', order: 'asc' }, facts)),
        ).toEqual(['Alien', 'Blade Runner', 'Dune', 'The Matrix']);
        expect(
            titles(sortRows(rows, { key: 'title', order: 'desc' }, facts)),
        ).toEqual(['The Matrix', 'Dune', 'Blade Runner', 'Alien']);
    });

    it('rates a series by its own rating, not its entries’', () => {
        expect(
            titles(sortRows(rows, { key: 'rating', order: 'desc' }, facts)),
        ).toEqual(['Blade Runner', 'The Matrix', 'Dune', 'Alien']);
    });

    it('dates a series from its first entry, and puts undated rows last either way', () => {
        expect(
            titles(sortRows(rows, { key: 'date', order: 'asc' }, facts)),
        ).toEqual(['Blade Runner', 'The Matrix', 'Dune', 'Alien']);
        expect(
            titles(sortRows(rows, { key: 'date', order: 'desc' }, facts)),
        ).toEqual(['Dune', 'The Matrix', 'Blade Runner', 'Alien']);
    });

    it('counts a series as added when its latest entry was', () => {
        expect(titles(sortRows(rows, DEFAULT_SORT, facts))).toEqual([
            'Dune',
            'Alien',
            'The Matrix',
            'Blade Runner',
        ]);
    });
});

describe('parseSort and formatSort', () => {
    it('round-trips a valid sort', () => {
        expect(parseSort('title-asc')).toEqual({ key: 'title', order: 'asc' });
        expect(formatSort({ key: 'rating', order: 'desc' })).toBe(
            'rating-desc',
        );
    });

    it('falls back to the default for anything else', () => {
        for (const v of [null, '', 'title', 'title-up', 'price-asc']) {
            expect(parseSort(v)).toEqual(DEFAULT_SORT);
        }
    });

    it('refuses a key the kind does not offer', () => {
        expect(parseSort('rating-desc', ['added', 'title'])).toEqual(
            DEFAULT_SORT,
        );
    });
});

describe('paging', () => {
    it('counts pages, never fewer than one', () => {
        expect(pageCount(0)).toBe(1);
        expect(pageCount(25)).toBe(1);
        expect(pageCount(26)).toBe(2);
    });

    it('reads a page from the URL within range', () => {
        expect(parsePage('3', 5)).toBe(3);
        expect(parsePage('9', 5)).toBe(5);
        for (const v of [null, '', '0', '-2', '1.5', 'two']) {
            expect(parsePage(v, 5)).toBe(1);
        }
    });

    it('slices a page', () => {
        const rows = Array.from({ length: 30 }, (_, i) => i);
        expect(pageOf(rows, 2)).toEqual([25, 26, 27, 28, 29]);
    });

    it.each([
        [1, 1, [1]],
        [1, 3, [1, 2, 3]],
        [5, 12, [1, '…', 4, 5, 6, '…', 12]],
        [1, 12, [1, 2, '…', 12]],
        [12, 12, [1, '…', 11, 12]],
        // A gap of a single page shows the page, not a "…".
        [4, 12, [1, 2, 3, 4, 5, '…', 12]],
        [3, 7, [1, 2, 3, 4, '…', 7]],
    ])('pageLinks(%i, %i)', (current, pages, expected) => {
        expect(pageLinks(current, pages)).toEqual(expected);
    });
});

describe('a series at a glance', () => {
    const s = (...statuses: string[]) => statuses.map((status) => ({ status }));

    it('derives a status from its entries', () => {
        expect(seriesStatus(s('COMPLETED', 'COMPLETED'))).toBe('COMPLETED');
        expect(seriesStatus(s('NOT_STARTED', 'NOT_STARTED'))).toBe(
            'NOT_STARTED',
        );
        expect(seriesStatus(s('COMPLETED', 'NOT_STARTED'))).toBe('IN_PROGRESS');
        expect(seriesStatus(s('IN_PROGRESS'))).toBe('IN_PROGRESS');
    });

    it('sums up progress', () => {
        const nouns = { one: 'book', many: 'books' };
        expect(seriesProgress(s('NOT_STARTED'), nouns)).toBe('1 book');
        expect(seriesProgress(s('COMPLETED', 'NOT_STARTED'), nouns)).toBe(
            '2 books, 1 finished',
        );
        expect(seriesProgress(s('COMPLETED', 'COMPLETED'), nouns)).toBe(
            '2 books, all finished',
        );
    });
});

describe('sortTitle', () => {
    it('drops a leading article only', () => {
        expect(sortTitle('The Way of Kings')).toBe('Way of Kings');
        expect(sortTitle('A Parade of Horribles')).toBe('Parade of Horribles');
        expect(sortTitle('Theatre')).toBe('Theatre');
    });
});
