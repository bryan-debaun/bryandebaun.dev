/** Longest brief the assistant accepts. */
export const MAX_BRIEF_CHARS = 2000;

/** What the browser sends to `/api/admin/ai/bet`. */
export interface BetAssistRequest {
    brief: string;
}

/** Check a request body; the error is for the admin. */
export function parseBetAssistRequest(
    body: unknown,
): { ok: true; value: BetAssistRequest } | { ok: false; error: string } {
    const brief =
        typeof body === 'object' && body !== null && 'brief' in body
            ? body.brief
            : undefined;
    if (typeof brief !== 'string' || !brief.trim()) {
        return {
            ok: false,
            error: 'Describe what you want the assistant to look for.',
        };
    }
    if (brief.length > MAX_BRIEF_CHARS) {
        return {
            ok: false,
            error: `Keep the brief under ${MAX_BRIEF_CHARS} characters.`,
        };
    }
    return { ok: true, value: { brief: brief.trim() } };
}

/**
 * The wire format of a bet-assistant run (#104): newline-delimited JSON, one
 * event a line, with the same content type as the writing assistant's stream
 * (`events.ts`).
 *
 * - `step`: the assistant is looking something up; `label` says what.
 * - `result`: the run finished. `proposal` is the model's structured answer,
 *   unchecked on the wire: the browser runs it through `parseBetProposal`.
 *   `model` is the model that answered, so a fallback is recorded truthfully.
 * - `error`: the run stopped without an answer; `message` is for the admin.
 */
export type BetAssistantEvent =
    | { type: 'step'; label: string }
    | { type: 'result'; proposal: unknown; model: string }
    | { type: 'error'; message: string };

/** Parse one line of the stream, or `null` if it is not a known event. */
export function parseBetAssistantEvent(line: string): BetAssistantEvent | null {
    let data: unknown;
    try {
        data = JSON.parse(line);
    } catch {
        return null;
    }
    if (typeof data !== 'object' || data === null || !('type' in data)) {
        return null;
    }
    if (data.type === 'step' && 'label' in data) {
        return typeof data.label === 'string'
            ? { type: 'step', label: data.label }
            : null;
    }
    if (data.type === 'result' && 'proposal' in data && 'model' in data) {
        return typeof data.model === 'string'
            ? { type: 'result', proposal: data.proposal, model: data.model }
            : null;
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
