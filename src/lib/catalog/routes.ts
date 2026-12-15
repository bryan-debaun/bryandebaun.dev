import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import type {
    AddReviewRequest,
    CreateAlbumRequest,
    CreateArtistRequest,
    CreateAuthorRequest,
    CreateBookRequest,
    CreateContentCreatorRequest,
    CreateMovieRequest,
    CreateSeriesRequest,
    CreateVideoGameRequest,
    UpdateAlbumRequest,
    UpdateArtistRequest,
    UpdateAuthorRequest,
    UpdateBookRequest,
    UpdateContentCreatorRequest,
    UpdateMovieRequest,
    UpdateSeriesRequest,
    UpdateVideoGameRequest,
} from '@bryandebaun/mcp-client';
import { requireAdmin } from '@/lib/auth-guard';
import { unwrapApiResponse } from '@/lib/api-response';
import { upstreamErrorResponse } from '@/lib/api-error';
import { adminApi, type McpApi, readJsonObject } from '@/lib/admin-api';
import { parseId } from './ids';

/**
 * Route handlers for the catalog kinds (#170). Each kind's route files are one
 * line each, `export const POST = bookRoutes.POST`, so every kind gets the
 * same guard, body parsing and error mapping, and a new kind is a new entry
 * here rather than three more copies of the same handler.
 *
 * The handlers are exported as named consts, not destructured, so the BDD
 * guard contract (src/app/__tests__/bdd-coverage.test.ts) still finds each
 * method by reading the route file.
 */

/** Next passes `params` as a promise; unit tests pass the plain object. */
export type IdContext = {
    params: { id: string } | Promise<{ id: string }>;
};

type Handler = (req: NextRequest) => Promise<Response>;
type IdHandler = (req: NextRequest, context: IdContext) => Promise<Response>;

const badRequest = (error: string) =>
    NextResponse.json({ error }, { status: 400 });

async function readId(context: IdContext): Promise<number | null> {
    return parseId((await context.params).id);
}

/** One catalog kind's writes, bound to its generated client methods. */
type Writes<C, U> = {
    /** Singular, lower case: used in error messages ("Failed to create book"). */
    noun: string;
    create: (api: McpApi, body: C) => Promise<unknown>;
    update: (api: McpApi, id: number, body: U) => Promise<unknown>;
    remove: (api: McpApi, id: number) => Promise<unknown>;
};

/**
 * Admin write handlers for one kind. `requireAdmin` runs before anything else,
 * so an anonymous or non-admin caller never gets as far as parsing a body.
 * The body is passed to the MCP server as sent: the server validates it.
 */
export function adminRoutes<C extends object, U extends object>(
    w: Writes<C, U>,
): {
    POST: Handler;
    PATCH: IdHandler;
    DELETE: IdHandler;
} {
    return {
        async POST(req) {
            const guard = await requireAdmin();
            if (guard) return guard;
            const body = await readJsonObject<C>(req);
            if (!body) return badRequest('Expected a JSON object');
            try {
                const res = await w.create(await adminApi(), body);
                return NextResponse.json(unwrapApiResponse(res), {
                    status: 201,
                });
            } catch (e) {
                return upstreamErrorResponse(e, `Failed to create ${w.noun}`);
            }
        },

        async PATCH(req, context) {
            const guard = await requireAdmin();
            if (guard) return guard;
            const id = await readId(context);
            if (id === null) return badRequest('Invalid id');
            const body = await readJsonObject<U>(req);
            if (!body) return badRequest('Expected a JSON object');
            try {
                const res = await w.update(await adminApi(), id, body);
                return NextResponse.json(unwrapApiResponse(res));
            } catch (e) {
                return upstreamErrorResponse(e, `Failed to update ${w.noun}`);
            }
        },

        async DELETE(_req, context) {
            const guard = await requireAdmin();
            if (guard) return guard;
            const id = await readId(context);
            if (id === null) return badRequest('Invalid id');
            try {
                await w.remove(await adminApi(), id);
                return new NextResponse(null, { status: 204 });
            } catch (e) {
                return upstreamErrorResponse(e, `Failed to delete ${w.noun}`);
            }
        },
    };
}

/** Public list read for client components: the MCP server's own body. */
export function publicListRoute(
    list: () => Promise<unknown>,
): () => Promise<Response> {
    return async () => {
        try {
            return NextResponse.json(await list());
        } catch (e) {
            return upstreamErrorResponse(e, 'Failed to fetch from MCP');
        }
    };
}

/** Public single-item read for client components: 404 when it doesn't exist. */
export function publicItemRoute(
    get: (id: number) => Promise<unknown | null>,
): IdHandler {
    return async (_req, context) => {
        const id = await readId(context);
        if (id === null) return badRequest('Invalid id');
        try {
            const item = await get(id);
            if (!item) {
                return NextResponse.json(
                    { error: 'Not found' },
                    { status: 404 },
                );
            }
            return NextResponse.json(item);
        } catch (e) {
            return upstreamErrorResponse(e, 'Failed to fetch from MCP');
        }
    };
}

export const bookRoutes = adminRoutes<CreateBookRequest, UpdateBookRequest>({
    noun: 'book',
    create: (api, body) => api.api.createBook(body),
    update: (api, id, body) => api.api.updateBook(id, body),
    remove: (api, id) => api.api.deleteBook(id),
});

export const authorRoutes = adminRoutes<
    CreateAuthorRequest,
    UpdateAuthorRequest
>({
    noun: 'author',
    create: (api, body) => api.api.createAuthor(body),
    update: (api, id, body) => api.api.updateAuthor(id, body),
    remove: (api, id) => api.api.deleteAuthor(id),
});

// The movie, game and creator update requests TSOA published carried the id
// in the body too. The URL decides which one changes, and the body's id is
// deprecated since client 2.0 (mcp-server#233), so none is sent: a stray one
// from the browser is dropped here.
function withoutId<T extends { id?: number }>({ id: _id, ...body }: T) {
    return body;
}

export const movieRoutes = adminRoutes<CreateMovieRequest, UpdateMovieRequest>({
    noun: 'movie',
    create: (api, body) => api.api.createMovie(body),
    update: (api, id, body) => api.api.updateMovie(id, withoutId(body)),
    remove: (api, id) => api.api.deleteMovie(id),
});

export const videoGameRoutes = adminRoutes<
    CreateVideoGameRequest,
    UpdateVideoGameRequest
>({
    noun: 'game',
    create: (api, body) => api.api.createVideoGame(body),
    update: (api, id, body) => api.api.updateVideoGame(id, withoutId(body)),
    remove: (api, id) => api.api.deleteVideoGame(id),
});

export const contentCreatorRoutes = adminRoutes<
    CreateContentCreatorRequest,
    UpdateContentCreatorRequest
>({
    noun: 'creator',
    create: (api, body) => api.api.createContentCreator(body),
    update: (api, id, body) =>
        api.api.updateContentCreator(id, withoutId(body)),
    remove: (api, id) => api.api.deleteContentCreator(id),
});

export const seriesRoutes = adminRoutes<
    CreateSeriesRequest,
    UpdateSeriesRequest
>({
    noun: 'series',
    create: (api, body) => api.api.createSeries(body),
    update: (api, id, body) => api.api.updateSeries(id, body),
    remove: (api, id) => api.api.deleteSeries(id),
});

export const albumRoutes = adminRoutes<CreateAlbumRequest, UpdateAlbumRequest>({
    noun: 'album',
    create: (api, body) => api.api.createAlbum(body),
    update: (api, id, body) => api.api.updateAlbum(id, body),
    remove: (api, id) => api.api.deleteAlbum(id),
});

export const artistRoutes = adminRoutes<
    CreateArtistRequest,
    UpdateArtistRequest
>({
    noun: 'artist',
    create: (api, body) => api.api.createArtist(body),
    update: (api, id, body) => api.api.updateArtist(id, body),
    remove: (api, id) => api.api.deleteArtist(id),
});

/**
 * A rating and review for one entry of a kind that is only rated through its
 * reviews: series (#195) and artists (#205). Each call is a new review, so
 * the entry keeps its history; the newest is what it shows.
 */
export function reviewRoute(
    noun: string,
    add: (api: McpApi, id: number, body: AddReviewRequest) => Promise<unknown>,
): IdHandler {
    return async (req, context) => {
        const guard = await requireAdmin();
        if (guard) return guard;
        const id = await readId(context);
        if (id === null) return badRequest('Invalid id');
        const body = await readJsonObject<AddReviewRequest>(req);
        if (!body) return badRequest('Expected a JSON object');
        try {
            const res = await add(await adminApi(), id, body);
            return NextResponse.json(unwrapApiResponse(res), { status: 201 });
        } catch (e) {
            return upstreamErrorResponse(e, `Failed to review ${noun}`);
        }
    };
}

export const addSeriesReview = reviewRoute('series', (api, id, body) =>
    api.api.addSeriesReview(id, body),
);

export const addArtistReview = reviewRoute('artist', (api, id, body) =>
    api.api.addArtistReview(id, body),
);
