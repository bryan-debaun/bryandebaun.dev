import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { openBetAssistantStream } from '@/lib/ai/bet-agent';
import { parseBetAssistRequest } from '@/lib/ai/bet-events';
import { aiErrorResponse } from '@/lib/ai/errors';
import { AI_STREAM_CONTENT_TYPE } from '@/lib/ai/events';

/**
 * POST /api/admin/ai/bet: the bet assistant (#104). Admin-only. Researches a
 * brief with the odds tools and streams NDJSON progress, ending in a
 * structured proposal (`src/lib/ai/bet-events.ts`). It never writes: the admin
 * saves the bet through the bet form. Answers JSON `{ error }` with 400/413
 * for a bad request and 429/502/503 when the API can't be reached.
 */

/** Several rounds of research; `bet-agent.ts` wraps up before this. */
export const maxDuration = 300;

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(req: NextRequest) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const contentLength = Number(req.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        return NextResponse.json(
            { error: 'Request too large.' },
            { status: 413 },
        );
    }

    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json(
            { error: 'Invalid JSON body.' },
            { status: 400 },
        );
    }

    const parsed = parseBetAssistRequest(body);
    if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    try {
        const stream = await openBetAssistantStream(
            parsed.value.brief,
            req.signal,
        );
        return new Response(stream, {
            headers: {
                'Content-Type': AI_STREAM_CONTENT_TYPE,
                'Cache-Control': 'no-store',
            },
        });
    } catch (e) {
        return aiErrorResponse(e, 'bet assistant');
    }
}
