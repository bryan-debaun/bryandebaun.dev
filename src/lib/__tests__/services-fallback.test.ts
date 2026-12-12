import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

// Force server-side branch by removing window
const originalWindow = (global as any).window;

vi.mock('@/lib/mcp', () => {
    return {
        createApi: vi.fn(),
    };
});

vi.mock('@/lib/server-fetch', () => {
    return {
        fetchWithFallback: vi.fn(),
    };
});

import { fetchWithFallback } from '@/lib/server-fetch';

// ensure the mock implementation is set before each test
const proxyResponses = (url: string) => {
    if (url.startsWith('/api/mcp/books/')) {
        return new Response(JSON.stringify({ id: 1, title: 'proxied book' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    }

    if (url === '/api/mcp/books') {
        return new Response(
            JSON.stringify({ books: [{ id: 1, title: 'proxied list' }] }),
            {
                status: 200,
                headers: { 'content-type': 'application/json' },
            },
        );
    }

    return new Response('{}', { status: 404 });
};

import { createApi } from '@/lib/mcp';
import { listBooks, getBookById } from '@/lib/services/books';

describe('services fallback behavior (server-side)', () => {
    beforeEach(() => {
        (global as any).window = undefined;
        // set the implementation for the proxy responses each test
        (fetchWithFallback as any).mockImplementation(async (url: string) =>
            proxyResponses(url),
        );
    });

    afterEach(() => {
        (global as any).window = originalWindow;
        (createApi as any).mockReset();
    });

    it('falls back to proxy when listBooks returns HTML-like payload', async () => {
        // Mock createApi to return an object whose api.listBooks resolves to an Axios-like object
        (createApi as any).mockImplementation(() => ({
            api: {
                listBooks: async () => ({ data: '<!doctype html>challenge' }),
            },
        }));

        const books = await listBooks();
        expect(books).toEqual([{ id: 1, title: 'proxied list' }]);
    });

    it('falls back to proxy when getBookById returns HTML-like payload', async () => {
        (createApi as any).mockImplementation(() => ({
            api: { getBook: async () => ({ data: '<html>not json</html>' }) },
        }));

        const book = await getBookById(1);
        expect(book).toEqual({ id: 1, title: 'proxied book' });
    });
});

// Issue #164: with MCP_BASE_URL set, the direct client call runs first. A 404
// means "no such book"; any other failure falls back to the proxy, and if that
// fails too the service throws instead of returning [] / null.
describe('services direct-call failures (server-side, MCP_BASE_URL set)', () => {
    const originalBase = process.env.MCP_BASE_URL;

    beforeEach(() => {
        (global as any).window = undefined;
        process.env.MCP_BASE_URL = 'https://mcp.example.test';
        (fetchWithFallback as any).mockClear();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        (global as any).window = originalWindow;
        if (originalBase === undefined) delete process.env.MCP_BASE_URL;
        else process.env.MCP_BASE_URL = originalBase;
        (createApi as any).mockReset();
        (fetchWithFallback as any).mockReset();
        vi.restoreAllMocks();
    });

    it('getBookById returns null on an upstream 404 without trying the proxy', async () => {
        (createApi as any).mockImplementation(() => ({
            api: {
                getBook: async () => {
                    throw Object.assign(new Error('Not Found'), {
                        response: { status: 404 },
                    });
                },
            },
        }));

        await expect(getBookById(9)).resolves.toBeNull();
        expect(fetchWithFallback).not.toHaveBeenCalled();
    });

    it('listBooks throws when both the direct call and the proxy fail', async () => {
        (createApi as any).mockImplementation(() => ({
            api: {
                listBooks: async () => {
                    throw new Error('connect ECONNREFUSED');
                },
            },
        }));
        (fetchWithFallback as any).mockResolvedValue(
            new Response(JSON.stringify({ error: 'Failed to fetch' }), {
                status: 504,
            }),
        );

        await expect(listBooks()).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 504,
        });
    });
});
