import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpstreamError } from '@/lib/upstream-error';

vi.mock('server-only', () => ({}));

const api = {
    listBooks: vi.fn(),
    getBook: vi.fn(),
    listAuthors: vi.fn(),
    getAuthor: vi.fn(),
};
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api }) }));

import { getAuthor, getBook, listAuthors, listBooks } from '../server';

/** An axios-shaped rejection, as the generated client throws. */
const upstream = (status: number) =>
    Object.assign(new Error(`Request failed with status code ${status}`), {
        response: { status },
    });

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

// #164: an empty result means "no rows", never "the MCP server is down".
describe('catalog reads', () => {
    it('listBooks returns the server list response as sent', async () => {
        const body = { books: [{ id: 1, title: 'A' }], total: 1 };
        api.listBooks.mockResolvedValue({ data: body });
        await expect(listBooks()).resolves.toEqual(body);
    });

    it('listBooks returns an empty list when there genuinely are no books', async () => {
        api.listBooks.mockResolvedValue({ data: { books: [], total: 0 } });
        await expect(listBooks()).resolves.toEqual({ books: [], total: 0 });
    });

    it('listBooks throws an UpstreamError carrying the upstream status', async () => {
        api.listBooks.mockRejectedValue(upstream(504));
        const err = await listBooks().catch((e: unknown) => e);
        expect(err).toBeInstanceOf(UpstreamError);
        expect(err).toMatchObject({ status: 504, operation: 'listBooks' });
    });

    it('a response of the wrong shape (an HTML challenge page) is a failure, not an empty list', async () => {
        api.listBooks.mockResolvedValue({
            data: '<!DOCTYPE html><html>Just a moment…</html>',
        });
        await expect(listBooks()).rejects.toMatchObject({
            name: 'UpstreamError',
            operation: 'listBooks',
        });
    });

    it('getBook returns the book, null on a 404, and throws otherwise', async () => {
        api.getBook.mockResolvedValueOnce({ data: { id: 42, title: 'B' } });
        await expect(getBook(42)).resolves.toEqual({ id: 42, title: 'B' });

        api.getBook.mockRejectedValueOnce(upstream(404));
        await expect(getBook(42)).resolves.toBeNull();

        api.getBook.mockRejectedValueOnce(upstream(502));
        await expect(getBook(42)).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 502,
            operation: 'getBook(42)',
        });
    });

    it('listAuthors throws an UpstreamError when the upstream is down', async () => {
        api.listAuthors.mockRejectedValue(upstream(503));
        await expect(listAuthors()).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 503,
        });
    });

    it('getAuthor returns null on a 404 and throws on other failures', async () => {
        api.getAuthor.mockRejectedValueOnce(upstream(404));
        await expect(getAuthor(7)).resolves.toBeNull();

        api.getAuthor.mockRejectedValueOnce(upstream(500));
        await expect(getAuthor(7)).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 500,
        });
    });
});
