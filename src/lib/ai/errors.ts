import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

/**
 * Turn a failure from the Anthropic API into the route's JSON error response.
 *
 * - No credentials, or a rejected key → 503: the assistant isn't set up.
 * - Rate limited → 429; overloaded → 503: try again shortly.
 * - Anything else (a bad request is our bug, a network failure is theirs) → 502.
 *
 * The SDK already retries the retryable statuses, so these are final.
 * `assistant` names the mode in the messages the admin sees.
 */
export function aiErrorResponse(
    err: unknown,
    assistant = 'writing assistant',
): NextResponse {
    if (
        err instanceof Anthropic.CredentialsError ||
        err instanceof Anthropic.AuthenticationError
    ) {
        logger.error('ai: not configured', err);
        return NextResponse.json(
            {
                error: `The ${assistant} is not configured (ANTHROPIC_API_KEY).`,
            },
            { status: 503 },
        );
    }
    if (err instanceof Anthropic.RateLimitError) {
        return NextResponse.json(
            { error: `The ${assistant} is busy. Try again in a minute.` },
            { status: 429 },
        );
    }
    if (err instanceof Anthropic.OverloadedError) {
        return NextResponse.json(
            { error: `The ${assistant} is busy. Try again in a minute.` },
            { status: 503 },
        );
    }
    logger.error('ai: request failed', err);
    return NextResponse.json(
        { error: `The ${assistant} is unavailable right now.` },
        { status: 502 },
    );
}
