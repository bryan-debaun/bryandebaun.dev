import { parseBetAssistantEvent } from './bet-events';
import { type BetProposal, parseBetProposal } from './bet-proposal';
import { errorMessageOf, ndjsonLines } from './ndjson';

/** A run that produced no usable answer; `message` is shown to the admin. */
export class BetAssistantError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'BetAssistantError';
    }
}

export interface BetAssistantAnswer {
    proposal: BetProposal;
    /** The model that answered. */
    model: string;
}

/**
 * Ask `/api/admin/ai/bet` to research a brief, calling `onStep` with each
 * lookup as it happens. Resolves with the checked proposal; rejects with a
 * {@link BetAssistantError} when there is none to show.
 */
export async function runBetAssistant(
    brief: string,
    onStep: (label: string) => void,
    signal?: AbortSignal,
): Promise<BetAssistantAnswer> {
    const res = await fetch('/api/admin/ai/bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief }),
        signal,
    });
    if (!res.ok || !res.body) {
        throw new BetAssistantError(await errorMessageOf(res));
    }

    for await (const line of ndjsonLines(res.body)) {
        const event = parseBetAssistantEvent(line);
        if (!event) continue;
        if (event.type === 'step') onStep(event.label);
        else if (event.type === 'error')
            throw new BetAssistantError(event.message);
        else {
            const proposal = parseBetProposal(event.proposal);
            if (!proposal) {
                throw new BetAssistantError(
                    "The assistant's answer was incomplete. Try again.",
                );
            }
            return { proposal, model: event.model };
        }
    }
    throw new BetAssistantError('The assistant stopped partway. Try again.');
}
