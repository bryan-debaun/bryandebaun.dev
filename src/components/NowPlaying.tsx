'use client';

import { useQuery } from '@tanstack/react-query';
import type { NowPlaying as Track } from '@/lib/services/now-playing';

/** How often the page asks again; the route is edge-cached for 15s. */
const POLL_MS = 30_000;

async function fetchNowPlaying(): Promise<Track | null> {
    const res = await fetch('/api/now-playing');
    if (!res.ok) throw new Error(`now-playing ${res.status}`);
    const body = (await res.json()) as { nowPlaying?: Track | null };
    return body.nowPlaying ?? null;
}

/**
 * "Now Playing": the Spotify track Bryan is listening to (#186).
 *
 * Renders nothing unless a track is playing right now. Idle, stale state and
 * failed reads all look the same, so a broken integration never shows on the
 * page.
 */
export default function NowPlaying() {
    const { data: track } = useQuery({
        queryKey: ['now-playing'],
        queryFn: fetchNowPlaying,
        refetchInterval: POLL_MS,
        retry: false,
    });
    if (!track) return null;

    return (
        <section>
            <h3>Now Playing</h3>
            <p>
                <strong>{track.title}</strong>
                {track.artists.length ? (
                    <> by {track.artists.join(', ')}</>
                ) : null}
                {track.album ? <> · {track.album}</> : null}
            </p>
        </section>
    );
}
