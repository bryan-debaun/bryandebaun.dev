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
