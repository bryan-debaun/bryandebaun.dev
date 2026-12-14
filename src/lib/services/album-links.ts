import 'server-only';
import { listAlbums } from '@/lib/catalog/server';
import { logger } from '@/lib/logger';
import type { NowPlaying } from './now-playing';

/**
 * Links the Listening tile's tracks to their album's page when the album is
 * in the library (#219), matched on the Spotify id the album stores.
 *
 * The library changes far less often than the tile is polled, so the
 * Spotify-id-to-album map is kept for a few minutes per server instance, and
 * only read at all when a track has an album id to match. A failure leaves
 * the tracks unlinked: the tile shows as it would without the library.
 */

/** How long the album map is kept. */
export const ALBUM_LINKS_TTL_MS = 5 * 60_000;

let cache: { at: number; bySpotifyId: Map<string, number> } | null = null;

async function albumsBySpotifyId(now: number): Promise<Map<string, number>> {
    if (cache && now - cache.at < ALBUM_LINKS_TTL_MS) return cache.bySpotifyId;
    const { albums } = await listAlbums();
    const bySpotifyId = new Map<string, number>();
    for (const a of albums) {
        if (a.spotifyId) bySpotifyId.set(a.spotifyId, a.id);
    }
    cache = { at: now, bySpotifyId };
    return bySpotifyId;
}

/** Forget the album map (tests). */
export function clearAlbumLinks(): void {
    cache = null;
}

/** A track as the browser gets it: an album link, never the Spotify album id. */
export type Linked<T extends NowPlaying> = Omit<T, 'albumId' | 'albumHref'> & {
    albumHref: string | null;
};

export async function linkAlbums<T extends NowPlaying>(
    tracks: T[],
    now: number = Date.now(),
): Promise<Linked<T>[]> {
    let bySpotifyId = new Map<string, number>();
    if (tracks.some((t) => t.albumId)) {
        try {
            bySpotifyId = await albumsBySpotifyId(now);
        } catch (e) {
            logger.warn('album links unavailable; tracks left unlinked', {
                error: e instanceof Error ? e.message : String(e),
            });
        }
    }
    return tracks.map(({ albumId, albumHref: _, ...track }) => {
        const id = albumId ? bySpotifyId.get(albumId) : undefined;
        return { ...track, albumHref: id ? `/albums/${id}` : null };
    });
}
