import { type NextRequest, NextResponse } from 'next/server';
import { DEFAULT_ACCENT, isAccent } from '@/lib/lumisona/accents';
import { withTones } from '@/lib/lumisona/draw';
import { speak } from '@/lib/lumisona/speak';
import { translateText } from '@/lib/lumisona/translate';
import { MAX_TEXT } from '@/lib/lumisona/types';

/** Seconds. The longest text takes a small server several. */
export const maxDuration = 60;

/**
 * English read aloud with the Lumisona script's sounds:
 * `GET /api/lumisona/speech?text=...`, as a WAV file. `accent` is a code from
 * accents.ts, and `tones=0` leaves the melody to the voice. Like the
 * translation, an answer never changes.
 */
export async function GET(request: NextRequest) {
    const { searchParams } = request.nextUrl;
    const text = searchParams.get('text') ?? '';
    const words = text.length > MAX_TEXT ? [] : translateText(text).words;
    if (words.length === 0) {
        return NextResponse.json(
            {
                error: `Text must have words in it, and ${MAX_TEXT} characters or fewer.`,
            },
            { status: 400 },
        );
    }
    const accent = searchParams.get('accent') ?? DEFAULT_ACCENT;
    if (!isAccent(accent)) {
        return NextResponse.json(
            { error: "There's no accent with that code." },
            { status: 400 },
        );
    }
    const tones = searchParams.get('tones') !== '0';
    return new NextResponse(
        await speak(
            words.map(({ ipa }) => withTones(ipa, tones)),
            accent,
        ),
        {
            headers: {
                'Content-Type': 'audio/wav',
                'Cache-Control': 'public, s-maxage=86400',
            },
        },
    );
}
