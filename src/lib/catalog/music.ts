import type { Album } from '@bryandebaun/mcp-client';

/** Helpers for the music pages (#205). */

/** Only web links become links: never a javascript: or data: URL. */
export const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

/**
 * The open.spotify.com page for a stored Spotify id. The server stores the
 * bare id (it takes a link or URI and keeps the id); anything else is
 * ignored rather than linked.
 */
export function spotifyUrl(
    kind: 'album' | 'artist',
    id?: string | null,
): string | undefined {
    if (!id || !/^[A-Za-z0-9]{10,40}$/.test(id)) return undefined;
    return `https://open.spotify.com/${kind}/${id}`;
}

/** Oldest release first; undated albums last, by title. */
export function byRelease<T extends Pick<Album, 'title' | 'releasedAt'>>(
    albums: T[],
): T[] {
    return [...albums].sort((a, b) => {
        if (a.releasedAt && b.releasedAt) {
            const d = a.releasedAt.localeCompare(b.releasedAt);
            if (d !== 0) return d;
        } else if (a.releasedAt) return -1;
        else if (b.releasedAt) return 1;
        return a.title.localeCompare(b.title);
    });
}

const MUSICBRAINZ_ID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SPOTIFY_ALBUM =
    /^(?:[A-Za-z0-9]{22}|spotify:album:[A-Za-z0-9]{22}|https:\/\/open\.spotify\.com\/(?:intl-[A-Za-z]{2}(?:-[A-Za-z]{2})?\/)?album\/[A-Za-z0-9]{22}\/?(?:\?.*)?)$/;

/** Whether `value` names a Spotify album: an id, a `spotify:album:` URI or a link. */
export const isSpotifyAlbum = (value: string) =>
    SPOTIFY_ALBUM.test(value.trim());

/**
 * The MCP server's album lookup query for an id, by its shape
 * (mcp-server#284): a MusicBrainz release group, a barcode (UPC or EAN), or
 * a Spotify album. The server checks each.
 */
export function albumLookupQuery(
    id: string,
): { musicbrainzId: string } | { upc: string } | { spotifyId: string } {
    const value = id.trim();
    if (MUSICBRAINZ_ID.test(value)) return { musicbrainzId: value };
    if (/^[\d\s-]+$/.test(value)) return { upc: value };
    return { spotifyId: value };
}

/** A track's length as a player shows it: `3:58`, `1:02:03`. */
export function formatLength(ms?: number | null): string | undefined {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
        return undefined;
    }
    const total = Math.round(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
