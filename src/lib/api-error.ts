import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { errorResponseStatus, upstreamStatusOf } from '@/lib/upstream-error';

/** The one JSON error body route handlers return: `{ "error": "<what failed>" }`. */
export type ApiErrorBody = { error: string };

/**
 * Turn a failed MCP call into a route-handler response: the upstream's own
 * 4xx/5xx status when it sent one, otherwise 502, with an {@link ApiErrorBody}.
 * Never a 200 with an empty payload.
 *
 * `message` is what the client sees, so keep it generic ("Failed to list
 * bets"); the upstream detail goes to the server log only.
 */
export function upstreamErrorResponse(
    err: unknown,
    message: string,
): NextResponse<ApiErrorBody> {
    const status = errorResponseStatus(err);
    logger.error(message, {
        status,
        upstreamStatus: upstreamStatusOf(err),
        error: err,
    });
    return NextResponse.json({ error: message }, { status });
}
