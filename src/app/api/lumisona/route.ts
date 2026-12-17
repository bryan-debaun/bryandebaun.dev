import { type NextRequest, NextResponse } from 'next/server';
import { translateText } from '@/lib/lumisona/translate';
import { MAX_TEXT } from '@/lib/lumisona/types';

/**
 * English to the Lumisona script's sounds: `GET /api/lumisona?text=...`. The
 * same text always gives the same answer, so the CDN may keep it for a day.
 */
export function GET(request: NextRequest) {
    const text = request.nextUrl.searchParams.get('text') ?? '';
    if (text.length > MAX_TEXT) {
        return NextResponse.json(
            { error: `Text must be ${MAX_TEXT} characters or fewer.` },
            { status: 400 },
        );
    }
    return NextResponse.json(translateText(text), {
        headers: { 'Cache-Control': 'public, s-maxage=86400' },
    });
}
