import type {
    AlbumDraft,
    BookDraft,
    CatalogSuggestion,
    MovieDraft,
    VideoGameDraft,
} from '@bryandebaun/mcp-client';
import type { FormValue, FormValues } from '@/components/catalog/CatalogForm';

/**
 * Title suggestions and lookups in the admin forms (#213, #204), from the
 * open catalogs mcp-server reaches (mcp-server#285): Open Library, TMDB,
 * IGDB, MusicBrainz (#205). The browser calls this site's admin routes, never the catalogs.
 */

export type Suggestion = CatalogSuggestion;

/** A failed suggest or lookup, with the status the admin route answered. */
export class LookupError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
    }
}

/** What a kind's form needs to offer suggestions and fill itself. */
export type TitleLookup = {
    /** The catalog, as credited under the field: "TMDB". */
    sourceName: string;
    sourceUrl: string;
    /** Extra credit the catalog's terms require, shown under the field. */
    notice?: string;
    suggest(query: string, signal?: AbortSignal): Promise<Suggestion[]>;
    /** The work with this id as form values; a `LookupError` 404 when none. */
    lookup(id: string): Promise<FormValues>;
    /** A field whose value can be looked up by itself, e.g. a book's ISBN (#204). */
    byField?: {
        name: string;
        /** Why the value can't be looked up, or null when it can. */
        invalid(value: string): string | null;
        /** Said when the catalog has nothing for the value. */
        notFound: string;
    };
};

const isEmpty = (v: FormValue | undefined) =>
    v === undefined ||
    v === null ||
    (typeof v === 'string' && v.trim() === '') ||
    (Array.isArray(v) && v.length === 0);

/**
 * `values` with `found` filling only the fields that are still empty, so
 * nothing already typed is overwritten (#213).
 */
export function fillEmpty(values: FormValues, found: FormValues): FormValues {
    const next = { ...values };
    for (const [name, value] of Object.entries(found)) {
        if (isEmpty(next[name]) && !isEmpty(value)) next[name] = value;
    }
    return next;
}

/** An ISO date as a date input wants it, or ''. */
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');

export function bookDraftValues(d: BookDraft): FormValues {
    return {
        title: d.title,
        description: d.description ?? '',
        isbn: d.isbn,
        publishedAt: day(d.publishedAt),
        authors: d.authors,
    };
}

export function movieDraftValues(d: MovieDraft): FormValues {
    return {
        title: d.title,
        description: d.description ?? '',
        releasedAt: day(d.releasedAt),
        tmdbId: d.tmdbId,
        imdbId: d.imdbId ?? '',
    };
}

/**
 * A game draft as form values. The library records one platform per game,
 * so it is filled only when the game is on exactly one of the three.
 */
export function gameDraftValues(d: VideoGameDraft): FormValues {
    return {
        title: d.title,
        description: d.description ?? '',
        releasedAt: day(d.releasedAt),
        igdbId: d.igdbId,
        platform: d.platforms.length === 1 ? d.platforms[0] : '',
    };
}

/** An album's type, artists by name, and its Cover Art Archive cover (#205). */
export function albumDraftValues(d: AlbumDraft): FormValues {
    return {
        title: d.title,
        albumType: d.albumType,
        releasedAt: day(d.releasedAt),
        artists: d.artists,
        coverUrl: d.coverUrl ?? '',
        musicbrainzId: d.musicbrainzId,
        upc: d.upc ?? '',
        spotifyId: d.spotifyId ?? '',
    };
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
    const res = await fetch(url, { signal });
    if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
            const body = (await res.json()) as { error?: unknown };
            if (typeof body.error === 'string') message = body.error;
        } catch {
            // Keep the generic message.
        }
        throw new LookupError(message, res.status);
    }
    return (await res.json()) as T;
}

/** The admin route segment for a kind: `books`, `movies`, `games`. */
export type LookupPath = 'books' | 'movies' | 'games' | 'albums';

export async function fetchSuggestions(
    path: LookupPath,
    query: string,
    signal?: AbortSignal,
): Promise<Suggestion[]> {
    const body = await getJson<{ suggestions?: Suggestion[] }>(
        `/api/admin/${path}/suggest?q=${encodeURIComponent(query)}`,
        signal,
    );
    return Array.isArray(body.suggestions) ? body.suggestions : [];
}

export function fetchDraft<T>(
    path: LookupPath,
    param: string,
    id: string,
): Promise<T> {
    return getJson<T>(
        `/api/admin/${path}/lookup?${param}=${encodeURIComponent(id)}`,
    );
}
