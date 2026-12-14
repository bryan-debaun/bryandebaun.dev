import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { unwrapApiResponse } from '@/lib/api-response';
import { adminApi, type McpApi } from '@/lib/admin-api';
import { logger } from '@/lib/logger';
import { upstreamStatusOf } from '@/lib/upstream-error';
import { albumLookupQuery } from '@/lib/catalog/music';

/**
 * The admin routes behind the title suggestions and lookups (#213, #204):
 * `GET /api/admin/{books,movies,games}/suggest?q=` and `.../lookup?<id>=`,
 * passed through to mcp-server's catalog lookups (mcp-server#285), which hold
 * the catalog keys and quotas.
 *
 * A catalog that is down (503), knows nothing of the id (404) or refuses it
 * (400) is an expected answer the form shows quietly, so it is passed on with
 * its status and logged as a warning, not an error.
 */

type Handler = (req: NextRequest) => Promise<Response>;

const PASSED_ON = new Set([400, 404, 503]);

function failure(err: unknown, what: string): NextResponse {
    const upstream = upstreamStatusOf(err);
    if (upstream !== undefined && PASSED_ON.has(upstream)) {
        const message = (err as { response?: { data?: { error?: unknown } } })
            .response?.data?.error;
        logger.warn(`${what}: upstream ${upstream}`);
        return NextResponse.json(
            {
                error:
                    typeof message === 'string'
                        ? message
                        : upstream === 404
                          ? 'Not found'
                          : `Failed to ${what}`,
            },
            { status: upstream },
        );
    }
    logger.error(`Failed to ${what}`, { upstreamStatus: upstream, error: err });
    return NextResponse.json({ error: `Failed to ${what}` }, { status: 502 });
}

/** One kind's suggest and lookup handlers, bound to its client methods. */
export function lookupRoutes(k: {
    /** Plural, lower case, for messages: "books". */
    noun: string;
    /** The lookup's id parameter, as the MCP server names it: "isbn". */
    idParam: string;
    suggest: (api: McpApi, q: string) => Promise<unknown>;
    lookup: (api: McpApi, id: string) => Promise<unknown>;
}): { suggest: Handler; lookup: Handler } {
    return {
        async suggest(req) {
            const guard = await requireAdmin();
            if (guard) return guard;
            const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';
            // Too short to search: an answer, not an error.
            if (q.length < 2) return NextResponse.json({ suggestions: [] });
            try {
                return NextResponse.json(
                    unwrapApiResponse(await k.suggest(await adminApi(), q)),
                );
            } catch (e) {
                return failure(e, `suggest ${k.noun}`);
            }
        },
        async lookup(req) {
            const guard = await requireAdmin();
            if (guard) return guard;
            const id = req.nextUrl.searchParams.get(k.idParam)?.trim();
            if (!id) {
                return NextResponse.json(
                    { error: `Expected ${k.idParam}` },
                    { status: 400 },
                );
            }
            try {
                return NextResponse.json(
                    unwrapApiResponse(await k.lookup(await adminApi(), id)),
                );
            } catch (e) {
                return failure(e, `look up ${k.noun}`);
            }
        },
    };
}

export const bookLookups = lookupRoutes({
    noun: 'books',
    idParam: 'isbn',
    suggest: (api, q) => api.api.suggestBooks({ q }),
    lookup: (api, isbn) => api.api.lookupBooks({ isbn }),
});

export const movieLookups = lookupRoutes({
    noun: 'movies',
    idParam: 'tmdbId',
    suggest: (api, q) => api.api.suggestMovies({ q }),
    lookup: (api, tmdbId) => api.api.lookupMovies({ tmdbId }),
});

export const gameLookups = lookupRoutes({
    noun: 'games',
    idParam: 'igdbId',
    suggest: (api, q) => api.api.suggestVideoGames({ q }),
    lookup: (api, igdbId) => api.api.lookupVideoGames({ igdbId }),
});

export const albumLookups = lookupRoutes({
    noun: 'albums',
    // A release group, a barcode or a Spotify album (mcp-server#284).
    idParam: 'id',
    suggest: (api, q) => api.api.suggestAlbums({ q }),
    lookup: (api, id) => api.api.lookupAlbums(albumLookupQuery(id)),
});
