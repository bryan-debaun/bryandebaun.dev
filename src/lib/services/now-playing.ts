import 'server-only';
import type { PlaybackState } from '@bryandebaun/mcp-client';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { toUpstreamError, UpstreamError } from '@/lib/upstream-error';

/**
 * What the site shows of Bryan's Spotify playback (#186): the track and
 * nothing else. Device, volume and history never leave the server.
 */
export type NowPlaying = {
    title: string;
    artists: string[];
    album: string | null;
};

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
