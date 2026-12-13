/**
 * The wire format of an admin AI stream: newline-delimited JSON, one event a
 * line. Shared by the route (which writes it) and the browser (which reads it).
 *
 * - `text`: the next piece of the model's answer.
 * - `done`: the answer is complete. `stopReason` is the API's: `end_turn` is a
 *   whole answer, `max_tokens` was cut off, `refusal` means it was declined
 *   (after any fallback), so the text so far must be discarded.
 * - `error`: the stream broke partway; discard the text so far.
 */
export type AiStreamEvent =
    | { type: 'text'; text: string }
    | { type: 'done'; stopReason: string | null }
    | { type: 'error'; message: string };

export const AI_STREAM_CONTENT_TYPE = 'application/x-ndjson; charset=utf-8';

/** Parse one line of the stream, or `null` if it is not a known event. */
export function parseAiStreamEvent(line: string): AiStreamEvent | null {
    let data: unknown;
    try {
        data = JSON.parse(line);
    } catch {
        return null;
    }
    if (typeof data !== 'object' || data === null || !('type' in data)) {
        return null;
    }
    if (data.type === 'text' && 'text' in data) {
        return typeof data.text === 'string'
            ? { type: 'text', text: data.text }
            : null;
    }
    if (data.type === 'done') {
        const stopReason =
            'stopReason' in data && typeof data.stopReason === 'string'
                ? data.stopReason
                : null;
        return { type: 'done', stopReason };
    }
    if (data.type === 'error') {
        const message =
            'message' in data && typeof data.message === 'string'
                ? data.message
                : 'The assistant stopped partway.';
        return { type: 'error', message };
    }
    return null;
}
