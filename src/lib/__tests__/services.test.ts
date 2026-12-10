import { afterEach, describe, it, expect, vi } from 'vitest';
import * as booksSvc from '../services/books';
import * as authorsSvc from '../services/authors';
import { fetchWithFallback } from '../server-fetch';
import { UpstreamError } from '../upstream-error';

vi.mock('../server-fetch', () => ({
    fetchWithFallback: vi.fn(),
}));

const mockedFetch = fetchWithFallback as unknown as ReturnType<typeof vi.fn>;

afterEach(() => {
    mockedFetch.mockReset();
    vi.restoreAllMocks();
});

// Issue #164: an empty result means "no rows", never "the MCP server is down".
describe('services — upstream down', () => {
    it('listBooks throws an UpstreamError on a non-ok proxy response (was: [])', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockedFetch.mockResolvedValue(new Response('{}', { status: 504 }));
        const err = await booksSvc.listBooks().catch((e: unknown) => e);
        expect(err).toBeInstanceOf(UpstreamError);
        expect(err).toMatchObject({ status: 504, operation: 'listBooks' });
    });

    it('listBooks still returns [] when the upstream genuinely has no books', async () => {
        mockedFetch.mockResolvedValue(
            new Response(JSON.stringify({ books: [], total: 0 }), {
                status: 200,
            }),
        );
        await expect(booksSvc.listBooks()).resolves.toEqual([]);
    });

    it('getBookById returns null on a 404 (no such book)', async () => {
        mockedFetch.mockResolvedValue(
            new Response(JSON.stringify({ error: 'Not found' }), {
                status: 404,
            }),
        );
        await expect(booksSvc.getBookById(42)).resolves.toBeNull();
    });

    it('getBookById throws an UpstreamError when the upstream is down (was: null)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockedFetch.mockResolvedValue(
            new Response(JSON.stringify({ error: 'Failed to fetch' }), {
                status: 502,
            }),
        );
        await expect(booksSvc.getBookById(42)).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 502,
            operation: 'getBookById(42)',
        });
    });

    it('listAuthors throws an UpstreamError on a non-ok proxy response (was: [])', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockedFetch.mockResolvedValue(new Response('{}', { status: 503 }));
        await expect(authorsSvc.listAuthors()).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 503,
        });
    });

    it('getAuthorById returns null on a 404 and throws on other failures', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mockedFetch.mockResolvedValueOnce(new Response('{}', { status: 404 }));
        await expect(authorsSvc.getAuthorById(7)).resolves.toBeNull();

        mockedFetch.mockResolvedValueOnce(new Response('{}', { status: 500 }));
        await expect(authorsSvc.getAuthorById(7)).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 500,
        });
    });
});
