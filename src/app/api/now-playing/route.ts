import { NextResponse } from 'next/server';
import { upstreamErrorResponse } from '@/lib/api-error';
import {
    getLikedTracks,
    getNowPlaying,
    getRecentTracks,
} from '@/lib/services/now-playing';

export const dynamic = 'force-dynamic';

/**
 * What's playing on Spotify, or what played last, or failing both what was
 * liked last, for the browser to poll (#186). The edge cache absorbs the
 * polling: every visitor sees the same answer, so one MCP read per 15s serves
 * them all. Each fallback is only asked for when the one before has nothing.
 */
export async function GET() {
    try {
        const nowPlaying = await getNowPlaying();
        const recent = nowPlaying ? [] : await getRecentTracks();
        const liked =
            nowPlaying || recent.length > 0 ? [] : await getLikedTracks();
        return NextResponse.json(
            { nowPlaying, recent, liked },
            {
                headers: {
                    'Cache-Control':
                        'public, s-maxage=15, stale-while-revalidate=15',
                },
            },
        );
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to fetch now playing');
    }
}
