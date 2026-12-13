import 'server-only';
import type { PlaybackState } from '@bryandebaun/mcp-client';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { logger } from '@/lib/logger';
import { toUpstreamError, UpstreamError } from '@/lib/upstream-error';

/**
 * What the site shows of Bryan's Spotify playback (#186): the current track,
 * or the last few when nothing is playing. Device, volume and anything older
 * never leave the server.
 */
export type NowPlaying = {
    title: string;
    artists: string[];
    album: string | null;
};

export type RecentTrack = NowPlaying & {
    /** ISO time the track was played. */
    playedAt: string;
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
    const { title, artists, album } = state.track;
    return { title, artists, album: album ?? null };
}

const isRecentTrack = (v: unknown): v is RecentTrack => {
    const t = v as RecentTrack;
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
            .map(({ title, artists, album, playedAt }) => ({
                title,
                artists,
                album: album ?? null,
                playedAt,
            }));
    } catch (e) {
        logger.warn('recent tracks unavailable', toUpstreamError('recent', e));
        return [];
    }
}
