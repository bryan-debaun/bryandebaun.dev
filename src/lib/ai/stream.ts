import 'server-only';
import { logger } from '@/lib/logger';
import { AI_MODEL, getAnthropic } from './client';
import type { AiStreamEvent } from './events';

export type AiEffort = 'low' | 'medium' | 'high';

/** A single-turn, tool-free request: the shape every text mode reduces to. */
export interface TextModeRequest {
    system: string;
    prompt: string;
    effort: AiEffort;
    /** Output cap, thinking included. */
    maxTokens: number;
}

const encoder = new TextEncoder();
const encode = (event: AiStreamEvent) =>
    encoder.encode(`${JSON.stringify(event)}\n`);

/**
 * Start a streamed answer and return it as an NDJSON byte stream
 * (see `events.ts`).
 *
 * The first event is read before this resolves. A missing key, a rate limit
 * or an unreachable API therefore rejects here, and the route can answer with
 * a real HTTP status. Failures after that point become an `error` line.
 *
 * Refusals: server-side fallback is on (`fallbacks: 'default'`), so a request
 * the model declines is retried on a fallback model in the same stream. Only
 * a refusal by the whole chain reaches the caller, as
 * `done` with `stopReason: 'refusal'`.
 */
export async function openTextStream(
    request: TextModeRequest,
    signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
    const stream = getAnthropic().beta.messages.stream(
        {
            model: AI_MODEL,
            max_tokens: request.maxTokens,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            output_config: { effort: request.effort },
            system: request.system,
            messages: [{ role: 'user', content: request.prompt }],
        },
        { signal },
    );
    const events = stream[Symbol.asyncIterator]();
    const first = await events.next();

    return new ReadableStream<Uint8Array>({
        async start(controller) {
            try {
                let next = first;
                while (!next.done) {
                    const event = next.value;
                    if (
                        event.type === 'content_block_delta' &&
                        event.delta.type === 'text_delta'
                    ) {
                        controller.enqueue(
                            encode({ type: 'text', text: event.delta.text }),
                        );
                    }
                    next = await events.next();
                }
                const message = await stream.finalMessage();
                controller.enqueue(
                    encode({ type: 'done', stopReason: message.stop_reason }),
                );
            } catch (err) {
                if (signal?.aborted) return;
                logger.error('ai: stream failed partway', err);
                try {
                    controller.enqueue(
                        encode({
                            type: 'error',
                            message:
                                'The assistant stopped partway. Try again.',
                        }),
                    );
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
            stream.abort();
        },
    });
}
