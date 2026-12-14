import 'server-only';
import type {
    AlbumWithTracks,
    Artist,
    AuthorWithBooks,
    BookWithAuthors,
    ContentCreator,
    ListAlbumsResponse,
    ListArtistsResponse,
    ListAuthorsResponse,
    ListBooksResponse,
    ListContentCreatorsResponse,
    ListMoviesResponse,
    ListSeriesResponse,
    ListVideoGamesResponse,
    Movie,
    Series,
    VideoGame,
} from '@bryandebaun/mcp-client';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { logger } from '@/lib/logger';
import { seriesOrder, type LibraryEntry } from './library';
import {
    isUpstreamNotFound,
    toUpstreamError,
    UpstreamError,
} from '@/lib/upstream-error';

/**
 * The one server-side read path from this site to the MCP catalog (#163).
 *
 * Server components and this app's route handlers call these functions; client
 * components never reach the MCP server directly, only through the route
 * handlers. Every read goes straight to the MCP client: no proxy hop, no
 * retry to a different origin. Reads are API-key only on the server, the same
 * for every visitor, so no user token is sent.
 *
 * Failures throw an {@link UpstreamError} so pages show their error state
 * instead of an empty list (#164). A response of the wrong shape (an HTML
 * challenge page, say) is a failure too: that check replaces the old
 * HTML-sniffing helpers.
 */

type McpApi = ReturnType<typeof createApi>;

const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);

async function read<T>(
    operation: string,
    call: (api: McpApi) => Promise<unknown>,
    isExpected: (payload: unknown) => payload is T,
): Promise<T> {
    let payload: unknown;
    try {
        payload = unwrapApiResponse<unknown>(await call(createApi()));
    } catch (e) {
        throw toUpstreamError(operation, e);
    }
    if (!isExpected(payload)) {
        throw new UpstreamError(operation, {
            reason: 'unexpected response shape',
        });
    }
    return payload;
}

/** A list read: any failure throws. */
async function readList<T>(
    operation: string,
    call: (api: McpApi) => Promise<unknown>,
    isExpected: (payload: unknown) => payload is T,
): Promise<T> {
    try {
        return await read(operation, call, isExpected);
    } catch (e) {
        logger.error(`${operation} failed`, e);
        throw e;
    }
}

/** A single-item read: `null` when the server answers 404, otherwise throws. */
async function readOne<T>(
    operation: string,
    call: (api: McpApi) => Promise<unknown>,
): Promise<T | null> {
    try {
        return await read(operation, call, (p): p is T => isObject(p));
    } catch (e) {
        if (isUpstreamNotFound(e)) return null;
        logger.error(`${operation} failed`, e);
        throw e;
    }
}

const hasArray =
    <T>(key: string) =>
    (p: unknown): p is T =>
        isObject(p) && Array.isArray(p[key]);

/** Entries per request when reading a whole list. */
export const LIST_PAGE = 100;
/** A ceiling on requests for one list, should `count` ever be wrong. */
const MAX_PAGES = 50;

type Page = { limit: number; offset: number };

/**
 * A whole list, read a page at a time (#195). The API answers 50 entries
 * unless asked for more, and the site used to never ask, so every kind
 * silently stopped at 50. This reads until it has `count` entries (or a short
 * page), and answers the first page's response with every entry in it.
 */
async function readAll<R extends { total?: number }>(
    operation: string,
    key: string,
    call: (api: McpApi, page: Page) => Promise<unknown>,
): Promise<R> {
    const items: unknown[] = [];
    let first: Record<string, unknown> | undefined;
    for (let n = 0; n < MAX_PAGES; n++) {
        const res = await readList<Record<string, unknown>>(
            operation,
            (api) => call(api, { limit: LIST_PAGE, offset: items.length }),
            hasArray(key),
        );
        first ??= res;
        const got = res[key] as unknown[];
        items.push(...got);
        const count = typeof res.count === 'number' ? res.count : null;
        if (got.length < LIST_PAGE || (count !== null && items.length >= count))
            break;
    }
    const all: Record<string, unknown> = {
        ...first,
        [key]: items,
        total: items.length,
    };
    if (!hasArray<R>(key)(all)) {
        throw new UpstreamError(operation, {
            reason: 'unexpected response shape',
        });
    }
    return all;
}

/** Only the entries of one series. */
export type ListFilter = { seriesId?: number };

/** Every book (`{ books, total }`), however many pages that takes. */
export function listBooks(filter: ListFilter = {}): Promise<ListBooksResponse> {
    return readAll('listBooks', 'books', (api, page) =>
        api.api.listBooks({ ...filter, ...page }),
    );
}

export function getBook(id: number): Promise<BookWithAuthors | null> {
    return readOne(`getBook(${id})`, (api) => api.api.getBook(id));
}

/** Every entry (`{ authors, total }`), however many pages that takes. */
export function listAuthors(): Promise<ListAuthorsResponse> {
    return readAll('listAuthors', 'authors', (api, page) =>
        api.api.listAuthors(page),
    );
}

export function getAuthor(id: number): Promise<AuthorWithBooks | null> {
    return readOne(`getAuthor(${id})`, (api) => api.api.getAuthor(id));
}

/** Every entry (`{ movies, total }`), however many pages that takes. */
export function listMovies(
    filter: ListFilter = {},
): Promise<ListMoviesResponse> {
    return readAll('listMovies', 'movies', (api, page) =>
        api.api.listMovies({ ...filter, ...page }),
    );
}

export function getMovie(id: number): Promise<Movie | null> {
    return readOne(`getMovie(${id})`, (api) => api.api.getMovie(id));
}

/** Every entry (`{ videoGames, total }`), however many pages that takes. */
export function listVideoGames(
    filter: ListFilter = {},
): Promise<ListVideoGamesResponse> {
    return readAll('listVideoGames', 'videoGames', (api, page) =>
        api.api.listVideoGames({ ...filter, ...page }),
    );
}

export function getVideoGame(id: number): Promise<VideoGame | null> {
    return readOne(`getVideoGame(${id})`, (api) => api.api.getVideoGame(id));
}

/** Every entry (`{ creators, total }`), however many pages that takes. */
export function listContentCreators(): Promise<ListContentCreatorsResponse> {
    return readAll('listContentCreators', 'creators', (api, page) =>
        api.api.listContentCreators(page),
    );
}

export function getContentCreator(id: number): Promise<ContentCreator | null> {
    return readOne(`getContentCreator(${id})`, (api) =>
        api.api.getContentCreator(id),
    );
}

/** Only the albums crediting one artist (#205). */
export type AlbumFilter = { artistId?: number };

/** Every album (`{ albums, total }`), however many pages that takes (#205). */
export function listAlbums(
    filter: AlbumFilter = {},
): Promise<ListAlbumsResponse> {
    return readAll('listAlbums', 'albums', (api, page) =>
        api.api.listAlbums({ ...filter, ...page }),
    );
}

/** An album with its track list (mcp-server#284). */
export function getAlbum(id: number): Promise<AlbumWithTracks | null> {
    return readOne(`getAlbum(${id})`, (api) => api.api.getAlbum(id));
}

/** Every artist (`{ artists, total }`), however many pages that takes. */
export function listArtists(): Promise<ListArtistsResponse> {
    return readAll('listArtists', 'artists', (api, page) =>
        api.api.listArtists(page),
    );
}

export function getArtist(id: number): Promise<Artist | null> {
    return readOne(`getArtist(${id})`, (api) => api.api.getArtist(id));
}

/** Every series, of every kind (#195). */
export function listSeries(): Promise<ListSeriesResponse> {
    return readAll('listSeries', 'series', (api, page) =>
        api.api.listSeries(page),
    );
}

export function getSeries(id: number): Promise<Series | null> {
    return readOne(`getSeries(${id})`, (api) => api.api.getSeries(id));
}

/** An entry's series and every entry in it, in series order. */
export type SeriesContext<T> = { series: Series; entries: T[] };

/**
 * The series an entry belongs to, for its detail page (#195). Extra, not
 * essential: if the series can't be read the page shows without it.
 */
export async function seriesContext<T extends LibraryEntry>(
    entry: T,
    list: (filter: ListFilter) => Promise<T[]>,
    date?: (item: T) => string | null | undefined,
): Promise<SeriesContext<T> | null> {
    if (entry.seriesId == null) return null;
    try {
        const [series, entries] = await Promise.all([
            getSeries(entry.seriesId),
            list({ seriesId: entry.seriesId }),
        ]);
        if (!series) return null;
        return {
            series,
            entries: seriesOrder(entries, { label: () => '', date }),
        };
    } catch (e) {
        logger.warn(`seriesContext(${entry.seriesId}) unavailable`, {
            error: e instanceof Error ? e.message : String(e),
        });
        return null;
    }
}
