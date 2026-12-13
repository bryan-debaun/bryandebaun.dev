import { parseAiStreamEvent } from './events';
import { errorMessageOf, ndjsonLines } from './ndjson';
import type { SuggestRequest } from './prose';

/** A suggestion that could not be produced; `message` is shown to the admin. */
export class SuggestionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SuggestionError';
    }
}

/**
 * Ask `/api/admin/ai/suggest` for a suggestion, calling `onText` with each
 * piece as it streams in. Resolves with the stop reason once the answer is
 * complete; rejects with a {@link SuggestionError} when it can't be used.
 */
export async function streamSuggestion(
    request: SuggestRequest,
    onText: (chunk: string) => void,
    signal?: AbortSignal,
): Promise<{ stopReason: string | null }> {
    const res = await fetch('/api/admin/ai/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal,
    });

    if (!res.ok || !res.body) {
        throw new SuggestionError(await errorMessageOf(res));
    }

    for await (const line of ndjsonLines(res.body)) {
        const event = parseAiStreamEvent(line);
        if (!event) continue;
        if (event.type === 'text') onText(event.text);
        else if (event.type === 'error')
            throw new SuggestionError(event.message);
        else if (event.stopReason === 'refusal')
            throw new SuggestionError('The assistant declined this request.');
        else return { stopReason: event.stopReason };
    }
    throw new SuggestionError('The assistant stopped partway. Try again.');
}
