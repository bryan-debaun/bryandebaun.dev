import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BookWithAuthors } from '@bryandebaun/mcp-client';
import { ItemStatus } from '@/lib/types';

const push = vi.fn();
vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push }),
}));

import { BooksTable } from '../books';

const book = (over: Partial<BookWithAuthors> = {}): BookWithAuthors => ({
    id: 1,
    title: 'Book 1',
    status: ItemStatus.NOT_STARTED,
    createdAt: '',
    updatedAt: '',
    authors: [],
    ...over,
});

type Call = { url: string; method: string; body?: unknown };
let calls: Call[];
let books: BookWithAuthors[];
let authors: { id: number; name: string }[];

const json = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status });

/** A fake of this site's catalog routes, recording what was sent. */
function fakeRoutes(failDelete = false) {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit = {}) => {
            const method = init.method ?? 'GET';
            const body = init.body ? JSON.parse(String(init.body)) : undefined;
            calls.push({ url, method, body });
            if (url === '/api/mcp/books') return json({ books, total: 0 });
            if (url === '/api/mcp/authors') return json({ authors, total: 0 });
            if (url === '/api/admin/authors') {
                const created = { id: 100 + authors.length, ...body };
                authors = [...authors, created];
                return json(created, 201);
            }
            if (url === '/api/admin/books' && method === 'POST') {
                const created = book({ id: 9, ...body });
                books = [...books, created];
                return json(created, 201);
            }
            const id = Number(url.split('/').pop());
            if (method === 'DELETE') {
                if (failDelete) return json({ error: 'Nope' }, 500);
                books = books.filter((b) => b.id !== id);
                return json(null, 204);
            }
            if (method === 'PATCH') {
                books = books.map((b) => (b.id === id ? { ...b, ...body } : b));
                return json(books.find((b) => b.id === id));
            }
            return json({ error: 'unexpected' }, 500);
        }),
    );
}

function renderTable(isAdmin = false) {
    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={qc}>
            <BooksTable books={books} isAdmin={isAdmin} />
        </QueryClientProvider>,
    );
}

const writes = () => calls.filter((c) => c.method !== 'GET');

beforeEach(() => {
    calls = [];
    authors = [{ id: 42, name: 'Ursula K. Le Guin' }];
    books = [
        book({
            id: 1,
            title: 'The Dispossessed',
            rating: 9,
            authors: [{ id: 42, name: 'Ursula K. Le Guin' }],
        }),
        book({ id: 2, title: 'Unrated', status: ItemStatus.COMPLETED }),
    ];
    fakeRoutes();
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe('BooksTable (public)', () => {
    it('renders the server items without fetching', () => {
        renderTable();
        expect(screen.getByText('The Dispossessed')).toBeTruthy();
        expect(calls).toEqual([]);
    });

    it('links the title and the authors to their detail pages', () => {
        renderTable();
        expect(
            screen
                .getByRole('link', { name: 'The Dispossessed' })
                .getAttribute('href'),
        ).toBe('/books/1');
        expect(
            screen
                .getByRole('link', { name: 'Ursula K. Le Guin' })
                .getAttribute('href'),
        ).toBe('/authors/42');
    });

    it('shows the rating, or a dash when unrated, and the status', () => {
        renderTable();
        const rated = screen.getByRole('link', {
            name: /open details for the dispossessed/i,
        });
        // "9", plus a "/10" suffix only phones see.
        expect(within(rated).getByText('9', { exact: false })).toBeTruthy();
        const unrated = screen.getByRole('link', {
            name: /open details for unrated/i,
        });
        expect(within(unrated).getByText('–')).toBeTruthy();
        // The status in words: once as the badge, once in the phone-only line.
        expect(within(unrated).getAllByText('Completed')).toHaveLength(2);
    });

    it('opens the detail page when a row is clicked, not twice from a link', () => {
        renderTable();
        fireEvent.click(
            screen.getByRole('link', { name: /open details for unrated/i }),
        );
        expect(push).toHaveBeenCalledWith('/books/2');
        push.mockClear();
        fireEvent.click(
            screen.getByRole('link', { name: 'Ursula K. Le Guin' }),
        );
        expect(push).not.toHaveBeenCalled();
    });

    it('has no admin controls', () => {
        renderTable();
        expect(screen.queryByRole('button', { name: /new book/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /^edit /i })).toBeNull();
        expect(screen.queryByRole('button', { name: /^delete /i })).toBeNull();
    });
});

describe('BooksTable (admin)', () => {
    it('creates a book with its rating and resolved authors, then shows it', async () => {
        renderTable(true);
        fireEvent.click(screen.getByRole('button', { name: '+ New Book' }));
        fireEvent.change(
            screen.getByLabelText(/title/i, { selector: 'input' }),
            {
                target: { value: '  Kindred ' },
            },
        );
        fireEvent.click(
            screen.getByRole('button', { name: 'Rate 8 out of 10' }),
        );
        const authorInput = screen.getByLabelText('Authors');
        fireEvent.change(authorInput, {
            target: { value: 'ursula k. le guin' },
        });
        fireEvent.keyDown(authorInput, { key: 'Enter' });
        // Left in the input: still counts on submit.
        fireEvent.change(authorInput, { target: { value: 'Octavia Butler' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes()).toEqual([
            {
                url: '/api/admin/authors',
                method: 'POST',
                body: { name: 'Octavia Butler' },
            },
            {
                url: '/api/admin/books',
                method: 'POST',
                body: {
                    title: 'Kindred',
                    status: ItemStatus.NOT_STARTED,
                    rating: 8,
                    authorIds: [42, 101],
                },
            },
        ]);
        expect(await screen.findByText('Kindred')).toBeTruthy();
    });

    it('leaves an unset rating out of a create', async () => {
        renderTable(true);
        fireEvent.click(screen.getByRole('button', { name: '+ New Book' }));
        fireEvent.change(
            screen.getByLabelText(/title/i, { selector: 'input' }),
            {
                target: { value: 'Plain' },
            },
        );
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(writes()).toHaveLength(1));
        expect(writes()[0].body).toEqual({
            title: 'Plain',
            status: ItemStatus.NOT_STARTED,
        });
    });

    it('edits a book: clearing the rating sends null', async () => {
        renderTable(true);
        fireEvent.click(
            screen.getByRole('button', { name: 'Edit The Dispossessed' }),
        );
        const title = screen.getByLabelText(/title/i, {
            selector: 'input',
        }) as HTMLInputElement;
        expect(title.value).toBe('The Dispossessed');
        expect(screen.getByText('Ursula K. Le Guin', { selector: 'span' }));
        fireEvent.click(screen.getByRole('button', { name: 'Clear rating' }));
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes()).toEqual([
            {
                url: '/api/admin/books/1',
                method: 'PATCH',
                body: {
                    title: 'The Dispossessed',
                    status: ItemStatus.NOT_STARTED,
                    rating: null,
                    // Not in a series: an edit says so, as it does the rating.
                    seriesId: null,
                    seriesPosition: null,
                    authorIds: [42],
                },
            },
        ]);
    });

    it('keeps the form open with an error when the save fails', async () => {
        vi.mocked(fetch).mockImplementation(async () =>
            json({ error: 'Failed to update book' }, 502),
        );
        renderTable(true);
        fireEvent.click(screen.getByRole('button', { name: 'Edit Unrated' }));
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Failed to save book.',
        );
        expect(screen.getByRole('dialog', { name: 'Edit Book' })).toBeTruthy();
    });

    it('requires a title', async () => {
        renderTable(true);
        fireEvent.click(screen.getByRole('button', { name: '+ New Book' }));
        fireEvent.submit(screen.getByRole('button', { name: 'Create' }));
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Title is required.',
        );
        expect(writes()).toEqual([]);
    });

    it('deletes after confirmation, removing the row at once', async () => {
        renderTable(true);
        fireEvent.click(
            screen.getByRole('button', { name: 'Delete The Dispossessed' }),
        );
        const confirm = screen.getByRole('dialog', {
            name: 'Confirm deletion',
        });
        fireEvent.click(
            within(confirm).getByRole('button', { name: 'Delete' }),
        );
        await waitFor(() =>
            expect(screen.queryByText('The Dispossessed')).toBeNull(),
        );
        expect(writes()).toEqual([
            { url: '/api/admin/books/1', method: 'DELETE', body: undefined },
        ]);
    });

    it('puts the row back and says so when the delete fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fakeRoutes(true);
        renderTable(true);
        fireEvent.click(screen.getByRole('button', { name: 'Delete Unrated' }));
        fireEvent.click(
            within(
                screen.getByRole('dialog', { name: 'Confirm deletion' }),
            ).getByRole('button', { name: 'Delete' }),
        );
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Failed to delete book: Nope',
        );
        expect(screen.getByText('Unrated')).toBeTruthy();
    });
});
