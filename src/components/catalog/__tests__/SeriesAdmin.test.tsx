import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BookWithAuthors, Series } from '@bryandebaun/mcp-client';
import { ItemStatus } from '@/lib/types';

vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push: vi.fn() }),
}));

import SeriesAdmin from '../SeriesAdmin';
import { BooksTable } from '../books';

const book = (over: Partial<BookWithAuthors>): BookWithAuthors => ({
    id: 1,
    title: 'Book',
    status: ItemStatus.NOT_STARTED,
    createdAt: '',
    updatedAt: '',
    authors: [],
    ...over,
});

const aSeries = (over: Partial<Series>): Series => ({
    id: 1,
    kind: 'book',
    title: 'Series',
    rating: null,
    review: null,
    ratedAt: null,
    createdAt: '',
    updatedAt: '',
    ...over,
});

type Call = { url: string; method: string; body?: unknown };
let calls: Call[];
let books: BookWithAuthors[];
let series: Series[];

const json = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status });

/** A fake of the series and book routes, recording every write. */
function fakeRoutes() {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit = {}) => {
            const method = init.method ?? 'GET';
            const body = init.body ? JSON.parse(String(init.body)) : undefined;
            if (method !== 'GET') calls.push({ url, method, body });
            if (url === '/api/mcp/books') return json({ books, total: 0 });
            if (url === '/api/mcp/movies') return json({ movies: [] });
            if (url === '/api/mcp/games') return json({ videoGames: [] });
            if (url === '/api/mcp/series') return json({ series });
            if (url === '/api/admin/series' && method === 'POST') {
                const created = aSeries({ id: 50, ...body });
                series = [...series, created];
                return json(created, 201);
            }
            if (/\/api\/admin\/series\/\d+\/reviews/.test(url)) {
                return json({ id: 1 }, 201);
            }
            const id = Number(url.split('/').pop());
            if (url.startsWith('/api/admin/books/') && method === 'PATCH') {
                books = books.map((b) => (b.id === id ? { ...b, ...body } : b));
                return json(books.find((b) => b.id === id));
            }
            if (url.startsWith('/api/admin/series/')) {
                if (method === 'DELETE') {
                    series = series.filter((s) => s.id !== id);
                    return json(null, 204);
                }
                series = series.map((s) =>
                    s.id === id ? { ...s, ...body } : s,
                );
                return json(series.find((s) => s.id === id));
            }
            return json({ error: 'unexpected' }, 500);
        }),
    );
}

const client = () =>
    new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });

function renderAdmin() {
    return render(
        <QueryClientProvider client={client()}>
            <SeriesAdmin series={series} books={books} movies={[]} games={[]} />
        </QueryClientProvider>,
    );
}

const card = (title: string) =>
    screen.getByRole('heading', { name: title }).closest('li') as HTMLElement;

beforeEach(() => {
    calls = [];
    series = [aSeries({ id: 1, title: 'Mistborn', rating: 8 })];
    books = [
        book({
            id: 10,
            title: 'The Final Empire',
            seriesId: 1,
            seriesPosition: 1,
        }),
        book({
            id: 11,
            title: 'The Well of Ascension',
            seriesId: 1,
            seriesPosition: 2,
        }),
        book({ id: 12, title: 'Elantris' }),
    ];
    fakeRoutes();
});
afterEach(() => vi.unstubAllGlobals());

describe('SeriesAdmin', () => {
    it("shows each kind's series with their entries in order", () => {
        renderAdmin();
        expect(
            screen.getByRole('heading', { name: 'Book series' }),
        ).toBeTruthy();
        expect(screen.getByText('No movie series yet.')).toBeTruthy();
        const items = within(card('Mistborn')).getAllByRole('listitem');
        expect(items.map((li) => li.textContent)).toEqual([
            '1The Final Empire',
            '2The Well of Ascension',
        ]);
        expect(within(card('Mistborn')).getByText('2 books')).toBeTruthy();
    });

    it('renders valid HTML (no block inside a paragraph)', () => {
        const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
        renderAdmin();
        const nesting = errors.mock.calls.filter((args) =>
            /cannot (be a descendant of|contain a nested)/.test(
                String(args[0]),
            ),
        );
        errors.mockRestore();
        expect(nesting).toEqual([]);
    });

    it("won't delete a series that still has entries", () => {
        series = [...series, aSeries({ id: 2, title: 'Empty' })];
        renderAdmin();
        const blocked = within(card('Mistborn')).getByRole('button', {
            name: 'Delete Mistborn',
        }) as HTMLButtonElement;
        expect(blocked.disabled).toBe(true);
        expect(blocked.getAttribute('aria-describedby')).toBeTruthy();
        expect(
            (
                screen.getByRole('button', {
                    name: 'Delete Empty',
                }) as HTMLButtonElement
            ).disabled,
        ).toBe(false);
    });

    it('creates a series with its entries and rating', async () => {
        series = [];
        books = books.map((b) => ({
            ...b,
            seriesId: undefined,
            seriesPosition: undefined,
        }));
        renderAdmin();
        fireEvent.click(
            screen.getByRole('button', { name: '+ New book series' }),
        );
        const dialog = screen.getByRole('dialog', { name: 'New book series' });
        fireEvent.change(within(dialog).getByLabelText(/Title/), {
            target: { value: 'Mistborn' },
        });
        const add = within(dialog).getByLabelText('Add a book');
        fireEvent.change(add, { target: { value: '10' } });
        fireEvent.change(add, { target: { value: '11' } });
        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Rate 9 out of 10' }),
        );
        fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(calls).toEqual([
            {
                url: '/api/admin/series',
                method: 'POST',
                body: { kind: 'book', title: 'Mistborn' },
            },
            {
                url: '/api/admin/series/50/reviews',
                method: 'POST',
                body: { rating: 9, body: null },
            },
            {
                url: '/api/admin/books/10',
                method: 'PATCH',
                body: { seriesId: 50, seriesPosition: 1 },
            },
            {
                url: '/api/admin/books/11',
                method: 'PATCH',
                body: { seriesId: 50, seriesPosition: 2 },
            },
        ]);
    });

    it('reorders and removes entries, leaving the details and rating alone', async () => {
        renderAdmin();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Mistborn' }));
        const dialog = screen.getByRole('dialog', { name: 'Edit Mistborn' });
        fireEvent.change(
            within(dialog).getByLabelText('Position of The Final Empire'),
            { target: { value: '2' } },
        );
        fireEvent.change(
            within(dialog).getByLabelText('Position of The Well of Ascension'),
            { target: { value: '1' } },
        );
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(calls.map((c) => [c.url, c.body])).toEqual([
            ['/api/admin/books/10', { seriesPosition: null }],
            ['/api/admin/books/11', { seriesPosition: null }],
            ['/api/admin/books/10', { seriesPosition: 2 }],
            ['/api/admin/books/11', { seriesPosition: 1 }],
        ]);
    });

    it('refuses two entries at one position', () => {
        renderAdmin();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Mistborn' }));
        const dialog = screen.getByRole('dialog', { name: 'Edit Mistborn' });
        fireEvent.change(
            within(dialog).getByLabelText('Position of The Final Empire'),
            { target: { value: '2' } },
        );
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
        expect(within(dialog).getByRole('alert').textContent).toBe(
            "Two books can't both be number 2.",
        );
        expect(calls).toEqual([]);
    });

    it('updates the details and posts a review only when they change', async () => {
        renderAdmin();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Mistborn' }));
        const dialog = screen.getByRole('dialog', { name: 'Edit Mistborn' });
        fireEvent.change(within(dialog).getByLabelText('Description'), {
            target: { value: 'The original trilogy' },
        });
        fireEvent.change(within(dialog).getByLabelText('Review'), {
            target: { value: 'Heists and metals.' },
        });
        fireEvent.click(
            within(dialog).getByRole('button', {
                name: 'Take The Well of Ascension out of the series',
            }),
        );
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(calls).toEqual([
            {
                url: '/api/admin/series/1',
                method: 'PATCH',
                body: {
                    title: 'Mistborn',
                    description: 'The original trilogy',
                },
            },
            {
                url: '/api/admin/series/1/reviews',
                method: 'POST',
                body: { rating: 8, body: 'Heists and metals.' },
            },
            {
                url: '/api/admin/books/11',
                method: 'PATCH',
                body: { seriesId: null, seriesPosition: null },
            },
        ]);
    });

    it('deletes an empty series', async () => {
        series = [...series, aSeries({ id: 2, title: 'Empty' })];
        renderAdmin();
        fireEvent.click(screen.getByRole('button', { name: 'Delete Empty' }));
        fireEvent.click(
            within(
                screen.getByRole('dialog', { name: 'Confirm deletion' }),
            ).getByRole('button', { name: 'Delete' }),
        );
        await waitFor(() =>
            expect(screen.queryByRole('heading', { name: 'Empty' })).toBeNull(),
        );
        expect(calls).toEqual([
            { url: '/api/admin/series/2', method: 'DELETE', body: undefined },
        ]);
    });
});

describe('an entry form with series', () => {
    function renderBooks() {
        return render(
            <QueryClientProvider client={client()}>
                <BooksTable books={books} series={series} isAdmin={true} />
            </QueryClientProvider>,
        );
    }

    it('shows where each entry sits in the admin list', () => {
        renderBooks();
        const row = screen
            .getByRole('link', { name: 'The Well of Ascension' })
            .closest('tr') as HTMLElement;
        expect(within(row).getByText('Mistborn #2')).toBeTruthy();
    });

    it('puts an entry in a series at a position', async () => {
        renderBooks();
        fireEvent.click(screen.getByRole('button', { name: 'Edit Elantris' }));
        const dialog = screen.getByRole('dialog', { name: 'Edit Book' });
        fireEvent.change(within(dialog).getByLabelText('Series'), {
            target: { value: '1' },
        });
        fireEvent.change(within(dialog).getByLabelText('Position'), {
            target: { value: '3' },
        });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(calls[0]).toMatchObject({
            url: '/api/admin/books/12',
            method: 'PATCH',
            body: { seriesId: 1, seriesPosition: 3 },
        });
    });

    it('refuses a position that is not a whole number from 1', () => {
        renderBooks();
        fireEvent.click(
            screen.getByRole('button', { name: 'Edit The Final Empire' }),
        );
        const dialog = screen.getByRole('dialog', { name: 'Edit Book' });
        fireEvent.change(within(dialog).getByLabelText('Position'), {
            target: { value: '0' },
        });
        // The browser's own check (min, step) stops a click; this is the
        // check behind it, for a submit that skips the browser's.
        fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);
        expect(within(dialog).getByRole('alert').textContent).toBe(
            'Position must be a whole number from 1.',
        );
        expect(calls).toEqual([]);
    });
});
