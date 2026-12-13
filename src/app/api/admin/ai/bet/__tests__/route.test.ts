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

/** The MCP client the tools reach: odds reads, plus a write that must never run. */
const mcp = vi.hoisted(() => ({
    findPositiveEv: vi.fn(),
    getEventOdds: vi.fn(),
    createBet: vi.fn(),
}));
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api: mcp }) }));

/** Each request takes the next turn: a message, or an error to throw. */
type Turn = { message: Record<string, unknown> } | { error: Error };
let turns: Turn[] = [];
const requests: Array<Record<string, unknown>> = [];

vi.mock('@/lib/ai/client', () => ({
    AI_MODEL: 'claude-opus-5-5',
    getAnthropic: () => ({
        beta: {
            messages: {
                stream: (params: Record<string, unknown>) => {
                    // Copy: the loop keeps appending to the same array.
                    requests.push({
                        ...params,
                        messages: [...(params.messages as unknown[])],
                    });
                    const turn = turns.shift();
                    if (!turn) throw new Error('no scripted turn left');
                    return {
                        async *[Symbol.asyncIterator]() {
                            if ('error' in turn) throw turn.error;
                            yield { type: 'message_start' };
                        },
                        finalMessage: async () => {
                            if ('error' in turn) throw turn.error;
                            return turn.message;
                        },
                        abort: vi.fn(),
                    };
                },
            },
        },
    }),
}));

import { requireAdmin } from '@/lib/auth-guard';
import { MAX_TOOL_ROUNDS } from '@/lib/ai/bet-prompt';
import { POST } from '../route';

const usage = { input_tokens: 1000, output_tokens: 200 };

const toolTurn = (id: string, name: string, input: unknown) => ({
    message: {
        model: 'claude-opus-5-5',
        stop_reason: 'tool_use',
        usage,
        content: [
            { type: 'thinking', thinking: '', signature: 'sig' },
            { type: 'tool_use', id, name, input },
        ],
    },
});

const proposal = {
    verdict: 'bet',
    summary: 'Bills ML at FanDuel.',
    bet: {
        sport: 'American Football',
        league: 'NFL',
        event: 'Bills @ Chiefs',
        market: 'moneyline',
        selection: 'Bills ML',
        line: null,
        oddsAmerican: 130,
        book: 'FanDuel',
        stake: null,
        estProb: 0.47,
        rationale: 'FanDuel +130 against a 47% consensus.',
        legs: [],
    },
};

const answerTurn = (text: string, extra: Record<string, unknown> = {}) => ({
    message: {
        model: 'claude-opus-5-5',
        stop_reason: 'end_turn',
        usage,
        content: [{ type: 'text', text }],
        ...extra,
    },
});

function post(body: unknown, headers: Record<string, string> = {}) {
    return new Request('http://localhost/api/admin/ai/bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as unknown as NextRequest;
}

async function events(res: Response) {
    const text = await res.text();
    return text
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l));
}

beforeEach(() => {
    vi.clearAllMocks();
    turns = [];
    requests.length = 0;
    mcp.findPositiveEv.mockResolvedValue({
        data: {
            threshold: 0.02,
            count: 1,
            opportunities: [{ book: 'FanDuel', price: 130 }],
            note: '',
        },
    });
});

describe('POST /api/admin/ai/bet', () => {
    it('is admin-only: a non-admin never reaches the model or the odds', async () => {
        vi.mocked(requireAdmin).mockResolvedValueOnce(
            NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
        );
        const res = await POST(post({ brief: 'NFL' }));
        expect(res.status).toBe(403);
        expect(requests).toHaveLength(0);
        expect(mcp.findPositiveEv).not.toHaveBeenCalled();
    });

    it.each([
        ['invalid JSON', '{', 400],
        ['no brief', {}, 400],
    ])('rejects %s', async (_label, body, status) => {
        const res = await POST(post(body));
        expect(res.status).toBe(status);
        expect(requests).toHaveLength(0);
    });

    it('rejects an oversized body', async () => {
        const res = await POST(
            post({ brief: 'x' }, { 'content-length': String(64 * 1024) }),
        );
        expect(res.status).toBe(413);
    });

    it('researches with the tools, then streams the proposal', async () => {
        turns = [
            toolTurn('t1', 'find_positive_ev', {
                sport: 'americanfootball_nfl',
            }),
            answerTurn(JSON.stringify(proposal)),
        ];
        const res = await POST(post({ brief: 'Sunday NFL, any edge?' }));
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toMatch(/ndjson/);

        expect(await events(res)).toEqual([
            {
                type: 'step',
                label: 'Scanning americanfootball_nfl for +EV prices',
            },
            { type: 'result', proposal, model: 'claude-opus-5-5' },
        ]);
        expect(mcp.findPositiveEv).toHaveBeenCalledWith(
            'americanfootball_nfl',
            {
                markets: undefined,
                regions: undefined,
                threshold: undefined,
            },
        );
        // Read-only: the assistant proposes, it never saves.
        expect(mcp.createBet).not.toHaveBeenCalled();

        // The first request: structured output, the odds tools, no forced tool.
        expect(requests[0]).toMatchObject({
            model: 'claude-opus-5-5',
            fallbacks: 'default',
            output_config: { format: { type: 'json_schema' } },
        });
        expect(requests[0].tool_choice).toBeUndefined();
        expect(
            String((requests[0].messages as { content: string }[])[0].content),
        ).toContain('<brief>\nSunday NFL, any edge?\n</brief>');

        // The second: the assistant turn as it came (thinking kept), then the result.
        const second = requests[1].messages as {
            role: string;
            content: unknown;
        }[];
        expect(second[1]).toEqual({
            role: 'assistant',
            content: toolTurn('t1', 'find_positive_ev', {
                sport: 'americanfootball_nfl',
            }).message.content,
        });
        expect(second[2]).toMatchObject({
            role: 'user',
            content: [{ type: 'tool_result', tool_use_id: 't1' }],
        });
    });

    it('passes a failed lookup back to the model as an error result', async () => {
        mcp.findPositiveEv.mockRejectedValueOnce(
            Object.assign(new Error('x'), { response: { status: 404 } }),
        );
        turns = [
            toolTurn('t1', 'find_positive_ev', { sport: 'curling' }),
            answerTurn(
                JSON.stringify({
                    verdict: 'no_bet',
                    summary: 'No such sport.',
                    bet: null,
                }),
            ),
        ];
        const out = await events(await POST(post({ brief: 'curling' })));
        expect(out.at(-1)).toMatchObject({
            type: 'result',
            proposal: { verdict: 'no_bet' },
        });
        const results = (requests[1].messages as { content: unknown }[])[2]
            .content;
        expect(results).toMatchObject([
            { type: 'tool_result', is_error: true },
        ]);
    });

    it(`wraps up after ${MAX_TOOL_ROUNDS} rounds: the last request forbids tools`, async () => {
        turns = [
            ...Array.from({ length: MAX_TOOL_ROUNDS }, (_, i) =>
                toolTurn(`t${i}`, 'find_positive_ev', { sport: 'soccer_epl' }),
            ),
            answerTurn(
                JSON.stringify({
                    verdict: 'no_bet',
                    summary: 'Nothing found.',
                    bet: null,
                }),
            ),
        ];
        const out = await events(await POST(post({ brief: 'EPL' })));
        expect(out.filter((e) => e.type === 'step')).toHaveLength(
            MAX_TOOL_ROUNDS,
        );
        expect(out.at(-1)).toMatchObject({ type: 'result' });

        expect(requests).toHaveLength(MAX_TOOL_ROUNDS + 1);
        expect(
            requests.slice(0, -1).every((r) => r.tool_choice === undefined),
        ).toBe(true);
        const last = requests.at(-1) as {
            tool_choice: unknown;
            messages: { content: unknown }[];
        };
        expect(last.tool_choice).toEqual({ type: 'none' });
        expect(last.messages.at(-1)?.content).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    type: 'text',
                    text: expect.stringMatching(/Research limit reached/),
                }),
            ]),
        );
    });

    it('stops with an error if the model still calls tools after the wrap-up', async () => {
        turns = Array.from({ length: MAX_TOOL_ROUNDS + 1 }, (_, i) =>
            toolTurn(`t${i}`, 'find_positive_ev', { sport: 'soccer_epl' }),
        );
        const out = await events(await POST(post({ brief: 'EPL' })));
        expect(out.at(-1)).toEqual({
            type: 'error',
            message: expect.stringMatching(/ran out of research rounds/),
        });
        // The call made after the wrap-up is never run.
        expect(mcp.findPositiveEv).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS);
    });

    it('stops at the token ceiling', async () => {
        const heavy = toolTurn('t1', 'find_positive_ev', {
            sport: 'soccer_epl',
        });
        heavy.message.usage = { input_tokens: 500_000, output_tokens: 0 };
        turns = [heavy];
        const out = await events(await POST(post({ brief: 'EPL' })));
        expect(out).toEqual([
            {
                type: 'error',
                message: expect.stringMatching(/research budget/),
            },
        ]);
        expect(mcp.findPositiveEv).not.toHaveBeenCalled();
    });

    it.each([
        ['a refusal', answerTurn('', { stop_reason: 'refusal' }), /declined/],
        [
            'an answer cut off',
            answerTurn('{"verdict":', { stop_reason: 'max_tokens' }),
            /too long/,
        ],
        [
            'an answer that is not a usable proposal',
            answerTurn('{"verdict":"bet","summary":"x","bet":null}'),
            /incomplete/,
        ],
    ])('reports %s as an error', async (_label, turn, message) => {
        turns = [turn];
        const out = await events(await POST(post({ brief: 'NFL' })));
        expect(out).toEqual([
            { type: 'error', message: expect.stringMatching(message) },
        ]);
    });

    it('reports a failure partway as an error line', async () => {
        turns = [
            toolTurn('t1', 'find_positive_ev', { sport: 'soccer_epl' }),
            { error: new Error('connection reset') },
        ];
        const out = await events(await POST(post({ brief: 'EPL' })));
        expect(out.at(-1)).toEqual({
            type: 'error',
            message: 'The assistant stopped partway. Try again.',
        });
    });

    it('answers 503 when the API key is missing', async () => {
        turns = [{ error: new Anthropic.CredentialsError('no key') }];
        const res = await POST(post({ brief: 'NFL' }));
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({
            error: 'The bet assistant is not configured (ANTHROPIC_API_KEY).',
        });
    });
});
