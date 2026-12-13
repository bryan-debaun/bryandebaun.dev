import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { fireEvent, render, screen } from '@testing-library/react';
import { UpstreamError } from '@/lib/upstream-error';

/**
 * Issue #164 — "upstream down" for a list and a detail path, end to end at the
 * unit level: the service throws, the page lets it propagate to its error
 * boundary, the boundary says the data couldn't be loaded, and the proxy route
 * handlers answer 5xx with the shared `{ error }` body instead of 200 + [].
 */

// Page modules are imported fresh per test; the first import compiles the
// page and its component tree, which can exceed the 5s default on a busy box.
vi.setConfig({ testTimeout: 30_000 });

vi.mock('server-only', () => ({}));

afterEach(() => {
    vi.doUnmock('@/lib/catalog/server');
    vi.doUnmock('@/lib/mcp');
    vi.resetModules();
    vi.restoreAllMocks();
});

const upstreamDown = (operation: string) =>
    new UpstreamError(operation, { status: 503 });

describe('pages propagate upstream failures to their error boundary', () => {
    it('list: /books rejects instead of rendering "No books"', async () => {
        vi.doMock('@/lib/catalog/server', () => ({
            listBooks: () => Promise.reject(upstreamDown('listBooks')),
        }));
        const { default: BooksPage } = await import('@/app/books/page');
        await expect(BooksPage()).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 503,
        });
    });

    it('detail: /books/[id] rejects instead of rendering "Book not found"', async () => {
        vi.doMock('@/lib/catalog/server', () => ({
            getBook: () => Promise.reject(upstreamDown('getBook(1)')),
        }));
        const { default: BookPage } = await import('@/app/books/[id]/page');
        await expect(
            BookPage({ params: Promise.resolve({ id: '1' }) }),
        ).rejects.toMatchObject({ name: 'UpstreamError' });
    });

    it('detail: a missing book (null) is a real 404 via notFound()', async () => {
        vi.doMock('@/lib/catalog/server', () => ({
            getBook: async () => null,
        }));
        const { default: BookPage } = await import('@/app/books/[id]/page');
        await expect(
            BookPage({ params: Promise.resolve({ id: '999' }) }),
        ).rejects.toMatchObject({ digest: expect.stringContaining('404') });
    });
});

describe.each([
    {
        path: 'movies',
        getter: 'getMovie',
        page: () => import('@/app/movies/[id]/page'),
    },
    {
        path: 'games',
        getter: 'getVideoGame',
        page: () => import('@/app/games/[id]/page'),
    },
    {
        path: 'creators',
        getter: 'getContentCreator',
        page: () => import('@/app/creators/[id]/page'),
    },
])('detail: /$path/[id]', ({ getter, page }) => {
    const load = async () => (await page()).default;

    it('rejects with the upstream error instead of rendering', async () => {
        vi.doMock('@/lib/catalog/server', () => ({
            [getter]: () => Promise.reject(upstreamDown(getter)),
        }));
        const Page = await load();
        await expect(
            Page({ params: Promise.resolve({ id: '1' }) }),
        ).rejects.toMatchObject({ name: 'UpstreamError' });
    });

    it('is a 404 when the item is missing or the id is not a number', async () => {
        const get = vi.fn(async () => null);
        vi.doMock('@/lib/catalog/server', () => ({ [getter]: get }));
        const Page = await load();
        for (const id of ['999', 'abc']) {
            await expect(
                Page({ params: Promise.resolve({ id }) }),
            ).rejects.toMatchObject({ digest: expect.stringContaining('404') });
        }
        expect(get).toHaveBeenCalledTimes(1);
    });
});

describe('error boundaries say the data could not be loaded', () => {
    it('renders the message, the digest reference and a working retry', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        const retry = vi.fn();
        const { default: BooksError } = await import('@/app/books/error');
        const error = Object.assign(new Error('An error occurred'), {
            digest: 'abc123',
        });

        render(<BooksError error={error} retry={retry} />);

        expect(screen.getByRole('heading', { name: 'Books' })).toBeVisible();
        expect(screen.getByRole('alert')).toHaveTextContent(
            /the books couldn.t be loaded/i,
        );
        expect(screen.getByText('Reference: abc123')).toBeInTheDocument();
        // Reported through the logger seam.
        expect(logged).toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(retry).toHaveBeenCalledOnce();
    });

    it('authors detail/list boundary uses its own subject', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { default: AuthorsError } = await import('@/app/authors/error');
        render(<AuthorsError error={new Error('boom')} retry={() => {}} />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            /the authors couldn.t be loaded/i,
        );
    });
});

describe('MCP proxy route handlers answer 5xx with the shared error body', () => {
    const econnrefused = () =>
        Object.assign(new Error('connect ECONNREFUSED'), {
            code: 'ECONNREFUSED',
        });

    // The handlers read through the real catalog module; only the MCP client
    // underneath is faked.
    const mockClient = (api: Record<string, unknown>) =>
        vi.doMock('@/lib/mcp', () => ({ createApi: () => ({ api }) }));

    it('list: GET /api/mcp/books → 502 { error } when the MCP server is down', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockClient({ listBooks: vi.fn().mockRejectedValue(econnrefused()) });
        const route = await import('@/app/api/mcp/books/route');

        const res = (await route.GET()) as Response;
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: 'Failed to fetch from MCP' });
    });

    it('detail: GET /api/mcp/books/[id] passes through an upstream 503', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockClient({
            getBook: vi.fn().mockRejectedValue(
                Object.assign(new Error('Service Unavailable'), {
                    response: { status: 503, data: 'down' },
                }),
            ),
        });
        const route = await import('@/app/api/mcp/books/[id]/route');

        const res = (await route.GET(
            new NextRequest('http://localhost/api/mcp/books/1'),
            { params: Promise.resolve({ id: '1' }) },
        )) as Response;
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ error: 'Failed to fetch from MCP' });
    });
});
