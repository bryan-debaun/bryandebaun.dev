'use client';

import { useQuery } from '@tanstack/react-query';
import type {
    NowPlaying as Track,
    RecentTrack,
} from '@/lib/services/now-playing';

/** How often the page asks again; the route is edge-cached for 15s. */
const POLL_MS = 30_000;

/** Past this, the recent list says so in its heading. */
const QUIET_AFTER_MS = 7 * 24 * 60 * 60_000;

type Listening = { nowPlaying: Track | null; recent: RecentTrack[] };

async function fetchListening(): Promise<Listening> {
    const res = await fetch('/api/now-playing');
    if (!res.ok) throw new Error(`now-playing ${res.status}`);
    const body = (await res.json()) as Partial<Listening>;
    return {
        nowPlaying: body.nowPlaying ?? null,
        recent: Array.isArray(body.recent) ? body.recent : [],
    };
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 365 * 24 * 3600],
    ['month', 30 * 24 * 3600],
    ['week', 7 * 24 * 3600],
    ['day', 24 * 3600],
    ['hour', 3600],
    ['minute', 60],
];

/** "12 minutes ago", "yesterday", "just now". */
export function timeAgo(iso: string, now: number): string {
    const seconds = Math.round((Date.parse(iso) - now) / 1000);
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    for (const [unit, size] of UNITS) {
        if (Math.abs(seconds) >= size) {
            return rtf.format(Math.round(seconds / size), unit);
        }
    }
    return 'just now';
}

function Byline({ track }: { track: Track }) {
    return (
        <>
            <strong>{track.title}</strong>
            {track.artists.length ? <> by {track.artists.join(', ')}</> : null}
        </>
    );
}

function Equalizer() {
    return (
        <span className="now-playing-eq" aria-hidden="true">
            <span />
            <span />
            <span />
        </span>
    );
}

/**
 * Bryan's Spotify listening (#186): the track playing right now, or the last
 * few when nothing is. Renders nothing when neither can be read, so a broken
 * integration never shows on the page.
 */
export default function NowPlaying() {
    // When the data arrived: the clock for "12 minutes ago", which stays
    // pure during render and moves on with each 30s poll.
    const { data, dataUpdatedAt: now } = useQuery({
        queryKey: ['now-playing'],
        queryFn: fetchListening,
        refetchInterval: POLL_MS,
        retry: false,
    });

    if (data?.nowPlaying) {
        const track = data.nowPlaying;
        return (
            <section>
                <h3 className="flex items-center gap-2">
                    Here&apos;s my current vibe <Equalizer />
                </h3>
                <p>
                    <Byline track={track} />
                    {track.album ? <> · {track.album}</> : null}
                </p>
            </section>
        );
    }

    if (!data?.recent.length) return null;

    const newest = Date.parse(data.recent[0].playedAt);
    const quiet = now - newest > QUIET_AFTER_MS;
    return (
        <section>
            <h3>
                {quiet
                    ? 'Been quiet lately — last few listens'
                    : 'My most recent listens'}
            </h3>
            <ol className="list-none pl-0">
                {data.recent.map((t) => (
                    <li key={`${t.playedAt}-${t.title}`}>
                        <Byline track={t} />{' '}
                        <time
                            dateTime={t.playedAt}
                            className="text-xs text-[var(--color-norwegian-500)] dark:text-[var(--color-norwegian-400)]"
                        >
                            · {timeAgo(t.playedAt, now)}
                        </time>
                    </li>
                ))}
            </ol>
        </section>
    );
}
