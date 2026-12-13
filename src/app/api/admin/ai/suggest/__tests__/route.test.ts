import Anthropic from '@anthropic-ai/sdk';
import { NextResponse, type NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/logger', () => ({
    logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('@/lib/auth-guard', () => ({
    requireAdmin: vi.fn().mockResolvedValue(null),
}));

/** What the fake API streams for the next request. */
let script: {
    events: Array<Record<string, unknown>>;
    stopReason?: string;
    failAt?: number;
    error?: Error;
};
const streamCalls: Array<Record<string, unknown>> = [];

vi.mock('@/lib/ai/client', () => ({
    AI_MODEL: 'claude-opus-5-5',
    getAnthropic: () => ({
        beta: {
            messages: {
                stream: (params: Record<string, unknown>) => {
                    streamCalls.push(params);
                    const { events, stopReason, failAt, error } = script;
                    return {
                        async *[Symbol.asyncIterator]() {
                            for (let i = 0; i < events.length; i++) {
                                if (i === failAt) throw error;
                                yield events[i];
                            }
                            if (failAt === events.length) throw error;
                        },
                        finalMessage: async () => ({
                            stop_reason: stopReason ?? 'end_turn',
                        }),
                        abort: vi.fn(),
                    };
                },
            },
        },
    }),
}));

import { requireAdmin } from '@/lib/auth-guard';
import { POST } from '../route';

const start = { type: 'message_start', message: {} };
const text = (t: string) => ({
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text: t },
});

function post(body: unknown, headers: Record<string, string> = {}) {
    return new Request('http://localhost/api/admin/ai/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as unknown as NextRequest;
}

async function lines(res: Response) {
    return (await res.text())
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l));
}

const valid = {
    field: 'article-summary',
    action: 'tighten',
    text: 'A rather long and wordy summary.',
};

describe('POST /api/admin/ai/suggest', () => {
    beforeEach(() => {
        vi.mocked(requireAdmin).mockResolvedValue(null);
        streamCalls.length = 0;
        script = { events: [start, text('A short'), text(' summary.')] };
    });

    it('returns the guard response for a non-admin and never calls the API', async () => {
        vi.mocked(requireAdmin).mockResolvedValue(
            NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
        );
        const res = await POST(post(valid));
        expect(res.status).toBe(403);
        expect(streamCalls).toHaveLength(0);
    });

    it('rejects invalid JSON and invalid requests with 400', async () => {
        expect((await POST(post('{nope'))).status).toBe(400);
        const res = await POST(post({ ...valid, field: 'password' }));
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ error: 'Unknown field.' });
        expect(streamCalls).toHaveLength(0);
    });

    it('rejects an oversized body with 413', async () => {
        const res = await POST(
            post(valid, { 'content-length': String(1024 * 1024) }),
        );
        expect(res.status).toBe(413);
    });

    it('streams the text as NDJSON, then done', async () => {
        const res = await POST(post(valid));
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain(
            'application/x-ndjson',
        );
        expect(await lines(res)).toEqual([
            { type: 'text', text: 'A short' },
            { type: 'text', text: ' summary.' },
            { type: 'done', stopReason: 'end_turn' },
        ]);
    });

    it('sends the prompt with Opus 5.5, low effort and server-side fallback', async () => {
        await (await POST(post(valid))).text();
        const params = streamCalls[0];
        expect(params.model).toBe('claude-opus-5-5');
        expect(params.fallbacks).toBe('default');
        expect(params.betas).toEqual(['server-side-fallback-2026-07-01']);
        expect(params.output_config).toEqual({ effort: 'low' });
        expect(JSON.stringify(params.messages)).toContain(valid.text);
    });

    it('reports a refusal by the whole chain as done/refusal', async () => {
        script = { events: [start], stopReason: 'refusal' };
        const res = await POST(post(valid));
        expect(await lines(res)).toEqual([
            { type: 'done', stopReason: 'refusal' },
        ]);
    });

    it('turns a failure partway into an error line', async () => {
        script = {
            events: [start, text('A sh')],
            failAt: 2,
            error: new Error('socket hang up'),
        };
        const res = await POST(post(valid));
        expect(res.status).toBe(200);
        const out = await lines(res);
        expect(out[0]).toEqual({ type: 'text', text: 'A sh' });
        expect(out.at(-1)?.type).toBe('error');
    });

    it('answers 503 when no credentials are configured', async () => {
        script = {
            events: [],
            failAt: 0,
            error: new Anthropic.CredentialsError('no key'),
        };
        const res = await POST(post(valid));
        expect(res.status).toBe(503);
        expect((await res.json()).error).toMatch(/not configured/);
    });

    it('answers 429 when rate limited', async () => {
        script = {
            events: [],
            failAt: 0,
            error: new Anthropic.RateLimitError(
                429,
                undefined,
                'rate limited',
                new Headers(),
            ),
        };
        expect((await POST(post(valid))).status).toBe(429);
    });

    it('answers 502 for any other failure before the first event', async () => {
        script = { events: [], failAt: 0, error: new Error('ECONNRESET') };
        expect((await POST(post(valid))).status).toBe(502);
    });
});
