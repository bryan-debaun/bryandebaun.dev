import 'server-only';
import type {
    AuthorWithBooks,
    BookWithAuthors,
    ContentCreator,
    ListAuthorsResponse,
    ListBooksResponse,
    ListContentCreatorsResponse,
    ListMoviesResponse,
    ListVideoGamesResponse,
    Movie,
    VideoGame,
} from '@bryandebaun/mcp-client';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { logger } from '@/lib/logger';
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

/** The full list response (`{ books, total }`), as the server sends it. */
export function listBooks(): Promise<ListBooksResponse> {
    return readList(
        'listBooks',
        (api) => api.api.listBooks(),
        hasArray<ListBooksResponse>('books'),
    );
}

export function getBook(id: number): Promise<BookWithAuthors | null> {
    return readOne(`getBook(${id})`, (api) => api.api.getBook(id));
}

/** The full list response (`{ authors, total }`), as the server sends it. */
export function listAuthors(): Promise<ListAuthorsResponse> {
    return readList(
        'listAuthors',
        (api) => api.api.listAuthors(),
        hasArray<ListAuthorsResponse>('authors'),
    );
}

export function getAuthor(id: number): Promise<AuthorWithBooks | null> {
    return readOne(`getAuthor(${id})`, (api) => api.api.getAuthor(id));
}

/** The full list response (`{ movies, total }`), as the server sends it. */
export function listMovies(): Promise<ListMoviesResponse> {
    return readList(
        'listMovies',
        (api) => api.api.listMovies(),
        hasArray<ListMoviesResponse>('movies'),
    );
}

export function getMovie(id: number): Promise<Movie | null> {
    return readOne(`getMovie(${id})`, (api) => api.api.getMovie(id));
}

/** The full list response (`{ videoGames, total }`), as the server sends it. */
export function listVideoGames(): Promise<ListVideoGamesResponse> {
    return readList(
        'listVideoGames',
        (api) => api.api.listVideoGames(),
        hasArray<ListVideoGamesResponse>('videoGames'),
    );
}

export function getVideoGame(id: number): Promise<VideoGame | null> {
    return readOne(`getVideoGame(${id})`, (api) => api.api.getVideoGame(id));
}

/** The full list response (`{ creators, total }`), as the server sends it. */
export function listContentCreators(): Promise<ListContentCreatorsResponse> {
    return readList(
        'listContentCreators',
        (api) => api.api.listContentCreators(),
        hasArray<ListContentCreatorsResponse>('creators'),
    );
}

export function getContentCreator(id: number): Promise<ContentCreator | null> {
    return readOne(`getContentCreator(${id})`, (api) =>
        api.api.getContentCreator(id),
    );
}
