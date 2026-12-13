import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { aiErrorResponse } from '@/lib/ai/errors';
import { AI_STREAM_CONTENT_TYPE } from '@/lib/ai/events';
import { parseSuggestRequest } from '@/lib/ai/prose';
import { buildProsePrompt } from '@/lib/ai/prose-prompt';
import { openTextStream } from '@/lib/ai/stream';

/**
 * POST /api/admin/ai/suggest: a streamed prose suggestion for one admin field
 * (#188). Admin-only. Answers with an NDJSON stream (`src/lib/ai/events.ts`),
 * or a JSON `{ error }` with 400/413 for a bad request and 429/502/503 when
 * the API can't be reached (`src/lib/ai/errors.ts`).
 */

/** A rewrite of a long article can take a couple of minutes to stream. */
export const maxDuration = 300;

/** Text and context are each capped at 60k characters; this bounds the JSON. */
const MAX_BODY_BYTES = 256 * 1024;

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

    const parsed = parseSuggestRequest(body);
    if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    try {
        const stream = await openTextStream(
            buildProsePrompt(parsed.value),
            req.signal,
        );
        return new Response(stream, {
            headers: {
                'Content-Type': AI_STREAM_CONTENT_TYPE,
                'Cache-Control': 'no-store',
            },
        });
    } catch (e) {
        return aiErrorResponse(e);
    }
}
