import { NextResponse } from 'next/server';
import { upstreamErrorResponse } from '@/lib/api-error';
import { getNowPlaying } from '@/lib/services/now-playing';

export const dynamic = 'force-dynamic';

/**
 * What's playing on Spotify, for the browser to poll (#186). The edge cache
 * absorbs the polling: every visitor sees the same answer, so one MCP read
 * per 15s serves them all.
 */
export async function GET() {
    try {
        return NextResponse.json(
            { nowPlaying: await getNowPlaying() },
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
