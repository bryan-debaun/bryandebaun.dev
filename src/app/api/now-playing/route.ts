import { NextResponse } from 'next/server';
import { upstreamErrorResponse } from '@/lib/api-error';
import { getNowPlaying, getRecentTracks } from '@/lib/services/now-playing';

export const dynamic = 'force-dynamic';

/**
 * What's playing on Spotify, or what played last, for the browser to poll
 * (#186). The edge cache absorbs the polling: every visitor sees the same
 * answer, so one MCP read per 15s serves them all. History is only asked for
 * when nothing is playing.
 */
export async function GET() {
    try {
        const nowPlaying = await getNowPlaying();
        const recent = nowPlaying ? [] : await getRecentTracks();
        return NextResponse.json(
            { nowPlaying, recent },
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
