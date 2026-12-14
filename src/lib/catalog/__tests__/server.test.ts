import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpstreamError } from '@/lib/upstream-error';

vi.mock('server-only', () => ({}));

const api = {
    listBooks: vi.fn(),
    getBook: vi.fn(),
    listAuthors: vi.fn(),
    getAuthor: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listVideoGames: vi.fn(),
    getVideoGame: vi.fn(),
    listContentCreators: vi.fn(),
    getContentCreator: vi.fn(),
    listSeries: vi.fn(),
    getSeries: vi.fn(),
    listAlbums: vi.fn(),
    getAlbum: vi.fn(),
    listArtists: vi.fn(),
    getArtist: vi.fn(),
};
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api }) }));

import {
    getAlbum,
    getArtist,
    getAuthor,
    getBook,
    getContentCreator,
    getMovie,
    getSeries,
    getVideoGame,
    LIST_PAGE,
    listSeries,
    seriesContext,
    listAlbums,
    listArtists,
    listAuthors,
    listBooks,
    listContentCreators,
    listMovies,
    listVideoGames,
} from '../server';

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

// The kinds added in #170 go through the same read helpers: each list is
// checked for its own array key, and each single read maps 404 to null.
describe.each([
    {
        list: listMovies,
        get: getMovie,
        key: 'movies',
        listFn: api.listMovies,
        getFn: api.getMovie,
    },
    {
        list: listVideoGames,
        get: getVideoGame,
        key: 'videoGames',
        listFn: api.listVideoGames,
        getFn: api.getVideoGame,
    },
    {
        list: listContentCreators,
        get: getContentCreator,
        key: 'creators',
        listFn: api.listContentCreators,
        getFn: api.getContentCreator,
    },
    {
        list: listAlbums,
        get: getAlbum,
        key: 'albums',
        listFn: api.listAlbums,
        getFn: api.getAlbum,
    },
    {
        list: listArtists,
        get: getArtist,
        key: 'artists',
        listFn: api.listArtists,
        getFn: api.getArtist,
    },
])('$key reads', ({ list, get, key, listFn, getFn }) => {
    it('returns the list response as sent', async () => {
        const body = { [key]: [{ id: 1 }], total: 1 };
        listFn.mockResolvedValue({ data: body });
        await expect(list()).resolves.toEqual(body);
    });

    it('rejects a list without its array', async () => {
        listFn.mockResolvedValue({ data: { books: [], total: 0 } });
        await expect(list()).rejects.toMatchObject({ name: 'UpstreamError' });
    });

    it('answers null for a 404 and throws for anything else', async () => {
        getFn.mockRejectedValueOnce(upstream(404));
        await expect(get(1)).resolves.toBeNull();
        getFn.mockRejectedValueOnce(upstream(500));
        await expect(get(1)).rejects.toMatchObject({ status: 500 });
    });
});

describe('albums by artist (#205)', () => {
    it('passes the artist filter with the page', async () => {
        api.listAlbums.mockResolvedValue({
            data: { albums: [{ id: 1 }], total: 1, count: 1 },
        });
        await listAlbums({ artistId: 4 });
        expect(api.listAlbums).toHaveBeenCalledWith({
            artistId: 4,
            limit: LIST_PAGE,
            offset: 0,
        });
    });
});

// #195: the API answers 50 entries unless asked for more; the site must read them all.
describe('reading a whole list', () => {
    const books = (from: number, n: number) =>
        Array.from({ length: n }, (_, i) => ({
            id: from + i,
            title: `B${from + i}`,
        }));

    it('reads page after page until it has every entry', async () => {
        const total = LIST_PAGE * 2 + 7;
        api.listBooks.mockImplementation(
            async ({ limit, offset }: { limit: number; offset: number }) => ({
                data: {
                    books: books(offset, Math.min(limit, total - offset)),
                    total: Math.min(limit, total - offset),
                    count: total,
                },
            }),
        );
        const res = await listBooks();
        expect(res.books).toHaveLength(total);
        expect(res.total).toBe(total);
        expect(api.listBooks).toHaveBeenCalledTimes(3);
        expect(api.listBooks.mock.calls.map((c) => c[0].offset)).toEqual([
            0,
            LIST_PAGE,
            LIST_PAGE * 2,
        ]);
    });

    it('stops at a full last page when count says so', async () => {
        api.listBooks.mockResolvedValue({
            data: {
                books: books(0, LIST_PAGE),
                total: LIST_PAGE,
                count: LIST_PAGE,
            },
        });
        await listBooks();
        expect(api.listBooks).toHaveBeenCalledTimes(1);
    });

    it('passes a series filter through', async () => {
        api.listMovies.mockResolvedValue({
            data: { movies: [], total: 0, count: 0 },
        });
        await listMovies({ seriesId: 7 });
        expect(api.listMovies).toHaveBeenCalledWith({
            seriesId: 7,
            limit: LIST_PAGE,
            offset: 0,
        });
    });

    it('fails as a whole when a later page fails', async () => {
        api.listBooks
            .mockResolvedValueOnce({
                data: {
                    books: books(0, LIST_PAGE),
                    total: LIST_PAGE,
                    count: 150,
                },
            })
            .mockRejectedValueOnce(upstream(503));
        await expect(listBooks()).rejects.toBeInstanceOf(UpstreamError);
    });
});

describe('series reads', () => {
    it('lists every series', async () => {
        const series = [{ id: 1, kind: 'book', title: 'Mistborn' }];
        api.listSeries.mockResolvedValue({
            data: { series, total: 1, count: 1 },
        });
        await expect(listSeries()).resolves.toMatchObject({ series });
    });

    it('gets one, or null on a 404', async () => {
        api.getSeries.mockResolvedValueOnce({
            data: { id: 1, title: 'Mistborn' },
        });
        await expect(getSeries(1)).resolves.toMatchObject({ id: 1 });
        api.getSeries.mockRejectedValueOnce(upstream(404));
        await expect(getSeries(2)).resolves.toBeNull();
    });
});

describe('seriesContext', () => {
    const entry = (id: number, pos: number | null) => ({
        id,
        title: `E${id}`,
        seriesId: 4,
        seriesPosition: pos,
    });

    it('is null for an entry outside any series, without a read', async () => {
        const list = vi.fn();
        await expect(seriesContext({ id: 1 }, list)).resolves.toBeNull();
        expect(list).not.toHaveBeenCalled();
    });

    it('gives the series and its entries in order', async () => {
        api.getSeries.mockResolvedValue({ data: { id: 4, title: 'DCC' } });
        const list = vi.fn(async () => [
            entry(2, 2),
            entry(3, null),
            entry(1, 1),
        ]);
        const ctx = await seriesContext(entry(2, 2), list);
        expect(list).toHaveBeenCalledWith({ seriesId: 4 });
        expect(ctx?.series).toMatchObject({ title: 'DCC' });
        expect(ctx?.entries.map((e) => e.id)).toEqual([1, 2, 3]);
    });

    it('lets the page show without its series when the read fails', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        api.getSeries.mockRejectedValue(upstream(503));
        await expect(
            seriesContext(entry(1, 1), async () => []),
        ).resolves.toBeNull();
    });
});
