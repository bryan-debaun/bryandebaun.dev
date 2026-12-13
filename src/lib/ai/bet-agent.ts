import 'server-only';
import type {
    BetaContentBlockParam,
    BetaMessage,
    BetaMessageParam,
    BetaToolUseBlock,
    BetaUsage,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { logger } from '@/lib/logger';
import { createApi } from '@/lib/mcp';
import type { BetAssistantEvent } from './bet-events';
import { BET_SYSTEM, betUserMessage, MAX_TOOL_ROUNDS } from './bet-prompt';
import { BET_PROPOSAL_SCHEMA, parseBetProposal } from './bet-proposal';
import { BET_TOOLS, describeToolCall, runBetTool } from './bet-tools';
import { AI_MODEL, getAnthropic } from './client';

/**
 * The bet assistant's agent loop (#104): Claude researches a brief with the
 * odds tools, then answers with a structured proposal (`bet-proposal.ts`).
 * Nothing here writes; the admin saves a bet through the bet form.
 *
 * Guardrails, per run:
 * - at most {@link MAX_TOOL_ROUNDS} rounds of tool calls;
 * - a soft token budget and a wall-clock deadline, past which the next
 *   request forbids tools (`tool_choice: none`) so the model answers with
 *   what it has instead of being cut off;
 * - a hard token ceiling, past which the run stops with an error;
 * - {@link MAX_TURN_TOKENS} of output per request, thinking included.
 */

export const MAX_TURN_TOKENS = 16_000;
/** Tokens processed (input, cache writes and reads, output) before wrapping up. */
export const SOFT_RUN_TOKENS = 300_000;
/** Tokens processed before the run is stopped outright. */
export const MAX_RUN_TOKENS = 400_000;
/** Past this, wrap up: the route's `maxDuration` is 300 s. */
export const DEADLINE_MS = 240_000;

const WRAP_UP =
    'Research limit reached. Answer now with what you have, without more tool calls.';

const encoder = new TextEncoder();
const encode = (event: BetAssistantEvent) =>
    encoder.encode(`${JSON.stringify(event)}\n`);

/** Everything a request processed, cached or not. */
export function tokensUsed(usage: BetaUsage): number {
    return (
        usage.input_tokens +
        usage.output_tokens +
        (usage.cache_creation_input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0)
    );
}

function request(
    messages: BetaMessageParam[],
    wrapUp: boolean,
    signal?: AbortSignal,
) {
    return getAnthropic().beta.messages.stream(
        {
            model: AI_MODEL,
            max_tokens: MAX_TURN_TOKENS,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            // The history only grows: cache it, so each round pays full
            // price only for what is new.
            cache_control: { type: 'ephemeral' },
            output_config: {
                effort: 'medium',
                format: { type: 'json_schema', schema: BET_PROPOSAL_SCHEMA },
            },
            system: BET_SYSTEM,
            tools: BET_TOOLS,
            ...(wrapUp ? { tool_choice: { type: 'none' as const } } : {}),
            messages,
        },
        { signal },
    );
}

/** The run's ending, as the event the browser receives. */
function finish(message: BetaMessage): BetAssistantEvent {
    if (message.stop_reason === 'refusal') {
        return {
            type: 'error',
            message: 'The assistant declined this request.',
        };
    }
    if (message.stop_reason === 'max_tokens') {
        return {
            type: 'error',
            message: 'The answer ran too long. Narrow the brief and try again.',
        };
    }
    const text = message.content
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('');
    let proposal: unknown = null;
    try {
        proposal = JSON.parse(text);
    } catch {
        /* checked below */
    }
    if (!parseBetProposal(proposal)) {
        logger.warn('ai: bet proposal failed validation', {
            stopReason: message.stop_reason,
            length: text.length,
        });
        return {
            type: 'error',
            message: "The assistant's answer was incomplete. Try again.",
        };
    }
    return { type: 'result', proposal, model: message.model };
}

/**
 * Start a run and return it as an NDJSON byte stream (`bet-events.ts`).
 *
 * As with `openTextStream`, the first event is read before this resolves, so
 * a missing key, a rate limit or an unreachable API rejects here and the
 * route can answer with a real status. Later failures become an `error` line.
 */
export async function openBetAssistantStream(
    brief: string,
    signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
    const started = Date.now();
    const odds = createApi().api;
    const messages: BetaMessageParam[] = [
        { role: 'user', content: betUserMessage(brief) },
    ];

    let current = request(messages, false, signal);
    const firstEvents = current[Symbol.asyncIterator]();
    const head = await firstEvents.next();

    return new ReadableStream<Uint8Array>({
        async start(controller) {
            const send = (event: BetAssistantEvent) =>
                controller.enqueue(encode(event));
            try {
                for (let next = head; !next.done; ) {
                    next = await firstEvents.next();
                }
                let message = await current.finalMessage();
                let used = tokensUsed(message.usage);
                let rounds = 0;

                for (;;) {
                    const calls = message.content.filter(
                        (b): b is BetaToolUseBlock => b.type === 'tool_use',
                    );
                    // A refusal can cut a call off mid-input: never run it.
                    if (
                        calls.length === 0 ||
                        message.stop_reason === 'refusal' ||
                        message.stop_reason === 'max_tokens'
                    ) {
                        send(finish(message));
                        return;
                    }
                    if (used >= MAX_RUN_TOKENS) {
                        logger.warn('ai: bet run hit its token ceiling', {
                            used,
                            rounds,
                        });
                        send({
                            type: 'error',
                            message:
                                'The assistant used up its research budget without an answer. Narrow the brief and try again.',
                        });
                        return;
                    }

                    rounds += 1;
                    for (const call of calls) {
                        send({
                            type: 'step',
                            label: describeToolCall(call.name, call.input),
                        });
                    }
                    const outcomes = await Promise.all(
                        calls.map((c) => runBetTool(c.name, c.input, odds)),
                    );
                    const results: BetaContentBlockParam[] = calls.map(
                        (call, i) => ({
                            type: 'tool_result',
                            tool_use_id: call.id,
                            content: outcomes[i].content,
                            ...(outcomes[i].isError ? { is_error: true } : {}),
                        }),
                    );

                    const wrapUp =
                        rounds >= MAX_TOOL_ROUNDS ||
                        used >= SOFT_RUN_TOKENS ||
                        Date.now() - started >= DEADLINE_MS;
                    if (wrapUp) results.push({ type: 'text', text: WRAP_UP });

                    // The whole turn goes back as it came, thinking included.
                    messages.push({
                        role: 'assistant',
                        content: message.content,
                    });
                    messages.push({ role: 'user', content: results });

                    current = request(messages, wrapUp, signal);
                    message = await current.finalMessage();
                    used += tokensUsed(message.usage);
                    if (
                        wrapUp &&
                        message.content.some((b) => b.type === 'tool_use')
                    ) {
                        send({
                            type: 'error',
                            message:
                                'The assistant ran out of research rounds. Narrow the brief and try again.',
                        });
                        return;
                    }
                }
            } catch (err) {
                if (signal?.aborted) return;
                logger.error('ai: bet run failed partway', err);
                try {
                    send({
                        type: 'error',
                        message: 'The assistant stopped partway. Try again.',
                    });
                } catch {
                    /* the reader is already gone */
                }
            } finally {
                try {
                    controller.close();
                } catch {
                    /* already closed by a cancel */
                }
            }
        },
        cancel() {
            current.abort();
        },
    });
}
