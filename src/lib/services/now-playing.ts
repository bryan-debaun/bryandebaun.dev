import 'server-only';
import type { PlaybackState } from '@bryandebaun/mcp-client';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { logger } from '@/lib/logger';
import { toUpstreamError, UpstreamError } from '@/lib/upstream-error';

/**
 * What the site shows of Bryan's Spotify playback (#186): the current track,
 * or the last few when nothing is playing, or failing those the songs he
 * liked most recently. Device, volume and anything older never leave the
 * server.
 */
export type NowPlaying = {
    title: string;
    artists: string[];
    album: string | null;
    /** The track on open.spotify.com, or `null` when it has no Spotify id (a local file). */
    url: string | null;
    /**
     * Spotify's id for the album, to find it in the library (#219). Read on
     * the server only: `/api/now-playing` swaps it for {@link albumHref}.
     */
    albumId?: string | null;
    /** The album's page on this site, when it is in the library (#219). */
    albumHref?: string | null;
};

/**
 * A Spotify album id exactly as Spotify sends it (22 base62 characters), or
 * `null`: an odd value means "no album to match", not an error.
 */
export function spotifyAlbumId(id: unknown): string | null {
    return typeof id === 'string' && /^[A-Za-z0-9]{22}$/.test(id) ? id : null;
}

/**
 * A Spotify track's public page, from its id. Spotify ids are base62, so
 * anything else is refused rather than put into a link.
 */
export function spotifyTrackUrl(id: unknown): string | null {
    return typeof id === 'string' && /^[A-Za-z0-9]{1,64}$/.test(id)
        ? `https://open.spotify.com/track/${id}`
        : null;
}

export type RecentTrack = NowPlaying & {
    /** ISO time the track was played. */
    playedAt: string;
};

export type LikedTrack = NowPlaying & {
    /** ISO time the track was saved to Liked Songs. */
    likedAt: string;
};

/** How many recent listens to show when nothing is playing. */
export const RECENT_LIMIT = 5;

/**
 * The MCP server polls Spotify every 15s and stamps each poll. State older
 * than this means its polling has stopped working (an expired refresh token,
 * say), so whatever it holds is not "now".
 */
export const STALE_AFTER_MS = 2 * 60_000;

const isPlaybackState = (v: unknown): v is PlaybackState =>
    typeof v === 'object' &&
    v !== null &&
    (v as PlaybackState).source === 'spotify' &&
    typeof (v as PlaybackState).timestamp === 'string' &&
    typeof (v as PlaybackState).is_playing === 'boolean';

/**
 * The track playing right now, or `null` when nothing is playing or the
 * server's state is stale. Throws an {@link UpstreamError} when the MCP read
 * fails.
 */
export async function getNowPlaying(
    now: number = Date.now(),
): Promise<NowPlaying | null> {
    let state: unknown;
    try {
        state = unwrapApiResponse(await createApi().api.nowPlaying());
    } catch (e) {
        throw toUpstreamError('nowPlaying', e);
    }
    if (!isPlaybackState(state)) {
        throw new UpstreamError('nowPlaying', {
            reason: 'unexpected response shape',
        });
    }

    const age = now - Date.parse(state.timestamp);
    if (!state.is_playing || !state.track || !(age <= STALE_AFTER_MS)) {
        return null;
    }
    const { id, title, artists, album } = state.track;
    return {
        title,
        artists,
        album: album ?? null,
        url: spotifyTrackUrl(id),
        // Sent by mcp-server#288 on; older servers leave it out.
        albumId: spotifyAlbumId((state.track as { albumId?: unknown }).albumId),
    };
}

type RecentItem = Omit<RecentTrack, 'url' | 'albumId'> & {
    id?: unknown;
    albumId?: unknown;
};

const isRecentTrack = (v: unknown): v is RecentItem => {
    const t = v as RecentItem;
    return (
        typeof t === 'object' &&
        t !== null &&
        typeof t.title === 'string' &&
        Array.isArray(t.artists) &&
        t.artists.every((a) => typeof a === 'string') &&
        typeof t.playedAt === 'string' &&
        !Number.isNaN(Date.parse(t.playedAt))
    );
};

/**
 * The last few tracks played, newest first, or `[]` when they can't be read.
 *
 * Best effort on purpose: this only fills the section when nothing is
 * playing, so a failure just leaves it empty. The server endpoint is
 * mcp-server#258; until the published client has a typed method for it, this
 * goes through the client's raw `request()` and checks the shape itself.
 */
export async function getRecentTracks(
    limit: number = RECENT_LIMIT,
): Promise<RecentTrack[]> {
    try {
        const res = await createApi().request<unknown>({
            path: '/api/spotify/recent',
            method: 'GET',
            query: { limit },
            secure: true,
            format: 'json',
        });
        const items = (unwrapApiResponse<{ items?: unknown }>(res) ?? {}).items;
        if (!Array.isArray(items)) throw new Error('unexpected response shape');
        return items
            .filter(isRecentTrack)
            .slice(0, limit)
            .map(({ id, title, artists, album, albumId, playedAt }) => ({
                title,
                artists,
                album: album ?? null,
                url: spotifyTrackUrl(id),
                albumId: spotifyAlbumId(albumId),
                playedAt,
            }));
    } catch (e) {
        logger.warn('recent tracks unavailable', toUpstreamError('recent', e));
        return [];
    }
}

/**
 * The songs most recently saved to Liked Songs, newest first, or `[]` when
 * they can't be read. The last fallback, for when Spotify has no listening
 * history to give (it often returns none), so best effort like
 * {@link getRecentTracks}. Only title, artists, album and when it was liked
 * are kept.
 */
export async function getLikedTracks(
    limit: number = RECENT_LIMIT,
): Promise<LikedTrack[]> {
    try {
        const page = unwrapApiResponse<{ items?: unknown }>(
            await createApi().api.liked({ limit }),
        );
        const items = page?.items;
        if (!Array.isArray(items)) throw new Error('unexpected response shape');
        return items
            .filter(isLikedItem)
            .slice(0, limit)
            .map(({ added_at, track }) => ({
                title: track.name,
                artists: track.artists.map((a) => a.name),
                album: track.album?.name ?? null,
                url: spotifyTrackUrl(track.id),
                albumId: spotifyAlbumId(track.album?.id),
                likedAt: added_at,
            }));
    } catch (e) {
        logger.warn('liked tracks unavailable', toUpstreamError('liked', e));
        return [];
    }
}

type LikedItem = {
    added_at: string;
    track: {
        id?: unknown;
        name: string;
        artists: { name: string }[];
        album?: { id?: unknown; name?: string } | null;
    };
};

const isLikedItem = (v: unknown): v is LikedItem => {
    const i = v as LikedItem;
    return (
        typeof i === 'object' &&
        i !== null &&
        typeof i.added_at === 'string' &&
        !Number.isNaN(Date.parse(i.added_at)) &&
        typeof i.track?.name === 'string' &&
        Array.isArray(i.track.artists) &&
        i.track.artists.every((a) => typeof a?.name === 'string')
    );
};
