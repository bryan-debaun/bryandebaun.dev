import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { BookDraft, Movie } from '@bryandebaun/mcp-client';

vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push: vi.fn() }),
}));

import { BooksTable } from '../books';
import { MoviesTable } from '../movies';

const dune: BookDraft = {
    title: 'Dune',
    description: 'Arrakis.',
    isbn: '9780441172719',
    publishedAt: '1965-08-01',
    authors: ['Frank Herbert'],
    coverUrl: null,
    source: {
        name: 'Open Library',
        id: 'OL1W',
        url: 'https://openlibrary.org',
    },
};

let urls: string[];

function wrap(ui: ReactNode) {
    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
    urls = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            urls.push(url);
            if (url.startsWith('/api/admin/books/suggest'))
                return new Response(
                    JSON.stringify({
                        suggestions: [
                            {
                                lookupId: dune.isbn,
                                title: 'Dune',
                                year: 1965,
                                credit: 'Frank Herbert',
                                imageUrl: null,
                                source: dune.source,
                            },
                        ],
                    }),
                );
            if (url === `/api/admin/books/lookup?isbn=${dune.isbn}`)
                return new Response(JSON.stringify(dune));
            if (url.startsWith('/api/admin/books/lookup'))
                return new Response('{"error":"Book not found"}', {
                    status: 404,
                });
            return new Response('{"x":[]}');
        }),
    );
});

afterEach(() => vi.unstubAllGlobals());

const openNewBook = () => {
    wrap(<BooksTable books={[]} isAdmin />);
    fireEvent.click(screen.getByRole('button', { name: '+ New Book' }));
};
const title = () =>
    screen.getByRole('combobox', { name: /Title/ }) as HTMLInputElement;
const field = (label: string) =>
    screen.getByLabelText(label, { exact: false }) as HTMLInputElement;

describe('filling a new book from Open Library (#213, #204)', () => {
    it('a picked suggestion fills the empty fields, not the typed ones', async () => {
        openNewBook();
        fireEvent.change(field('Description'), {
            target: { value: 'My own words.' },
        });
        fireEvent.change(screen.getByRole('combobox', { name: /Title/ }), {
            target: { value: 'dune' },
        });
        fireEvent.click(
            await screen.findByRole('option', { name: /Dune \(1965\)/ }),
        );

        await screen.findByText(
            'Filled the empty fields from Open Library. Check them before saving.',
        );
        expect(title().value).toBe('Dune');
        expect(field('Description').value).toBe('My own words.');
        expect(field('ISBN').value).toBe(dune.isbn);
        expect(field('Published Date').value).toBe('1965-08-01');
        expect(
            screen.getByRole('button', { name: 'Remove Frank Herbert' }),
        ).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Open Library' })).toBeTruthy();
    });

    it('Look up by ISBN fills the form', async () => {
        openNewBook();
        fireEvent.change(field('ISBN'), {
            target: { value: '978-0441172719' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Look up' }));
        await waitFor(() => expect(title().value).toBe('Dune'));
        expect(urls).toContain(`/api/admin/books/lookup?isbn=${dune.isbn}`);
    });

    it('an invalid ISBN is caught before asking anyone', () => {
        openNewBook();
        fireEvent.change(field('ISBN'), { target: { value: '12345' } });
        fireEvent.click(screen.getByRole('button', { name: 'Look up' }));
        expect(
            screen.getByText("That isn't a valid ISBN-10 or ISBN-13."),
        ).toBeTruthy();
        expect(urls.some((u) => u.includes('/lookup'))).toBe(false);
    });

    it('an ISBN nobody knows says so', async () => {
        openNewBook();
        fireEvent.change(field('ISBN'), { target: { value: '9780306406157' } });
        fireEvent.keyDown(field('ISBN'), { key: 'Enter' });
        await screen.findByText('No book found for that ISBN.');
        expect(title().value).toBe('');
    });
});

describe('movies credit TMDB', () => {
    const movie: Movie = {
        id: 3,
        title: 'Arrival',
        status: 'COMPLETED',
        createdAt: '',
        updatedAt: '',
    };

    it('shows the TMDB notice when creating, a plain title when editing', () => {
        wrap(<MoviesTable movies={[movie]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: '+ New Movie' }));
        expect(screen.getByRole('combobox', { name: /Title/ })).toBeTruthy();
        expect(
            screen.getByText(
                'This product uses the TMDB API but is not endorsed or certified by TMDB.',
                { exact: false },
            ),
        ).toBeTruthy();
        expect(screen.getByLabelText('TMDB ID')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        fireEvent.click(screen.getByRole('button', { name: 'Edit Arrival' }));
        expect(screen.queryByRole('combobox', { name: /Title/ })).toBeNull();
        expect(screen.getByLabelText('Title', { exact: false })).toBeTruthy();
    });
});
