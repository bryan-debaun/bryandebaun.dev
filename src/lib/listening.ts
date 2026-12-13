import type {
    LikedTrack,
    NowPlaying,
    RecentTrack,
} from '@/lib/services/now-playing';

/**
 * Client-side helpers for Bryan's Spotify listening (#186), read from the
 * edge-cached `/api/now-playing` route by the home page's Listening tile.
 */

export type Listening = {
    nowPlaying: NowPlaying | null;
    recent: RecentTrack[];
    liked: LikedTrack[];
};

export async function fetchListening(): Promise<Listening> {
    const res = await fetch('/api/now-playing');
    if (!res.ok) throw new Error(`now-playing ${res.status}`);
    const body = (await res.json()) as Partial<Listening>;
    return {
        nowPlaying: body.nowPlaying ?? null,
        recent: Array.isArray(body.recent) ? body.recent : [],
        liked: Array.isArray(body.liked) ? body.liked : [],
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
