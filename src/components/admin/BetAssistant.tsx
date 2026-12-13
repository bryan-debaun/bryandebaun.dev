'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
    BetAssistantError,
    type BetAssistantAnswer,
    runBetAssistant,
} from '@/lib/ai/bet-client';
import { MAX_BRIEF_CHARS } from '@/lib/ai/bet-events';
import {
    type BetDraft,
    expectedValue,
    proposalToDraft,
} from '@/lib/ai/bet-proposal';
import {
    formatAmericanOdds,
    formatCurrency,
    formatPercent,
    formatRoi,
    marketLabel,
} from '@/lib/bets';

type Props = {
    /** Open the bet form with this draft; the admin reviews it and saves. */
    onUseDraft: (draft: BetDraft) => void;
    onClose: () => void;
};

const muted =
    'text-[var(--color-norwegian-600)] dark:text-[var(--color-norwegian-300)]';

/**
 * The bet assistant (#104): the admin describes what to look for, the
 * assistant researches current odds and proposes one bet or none. The
 * proposal only prefills the bet form; nothing is saved from here.
 */
export default function BetAssistant({ onUseDraft, onClose }: Props) {
    const briefId = useId();
    const [brief, setBrief] = useState('');
    const [running, setRunning] = useState(false);
    const [steps, setSteps] = useState<string[]>([]);
    const [answer, setAnswer] = useState<BetAssistantAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);
    const controllerRef = useRef<AbortController | null>(null);

    useEffect(() => () => controllerRef.current?.abort(), []);

    async function research() {
        if (!brief.trim()) return;
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;
        setRunning(true);
        setSteps([]);
        setAnswer(null);
        setError(null);
        try {
            const result = await runBetAssistant(
                brief,
                (label) => setSteps((prev) => [...prev, label]),
                controller.signal,
            );
            setAnswer(result);
        } catch (err) {
            if (controller.signal.aborted) return;
            setError(
                err instanceof BetAssistantError
                    ? err.message
                    : 'The assistant could not be reached. Try again.',
            );
        } finally {
            if (controllerRef.current === controller) {
                controllerRef.current = null;
                setRunning(false);
            }
        }
    }

    function stop() {
        controllerRef.current?.abort();
        controllerRef.current = null;
        setRunning(false);
    }

    const proposal = answer?.proposal;
    const bet = proposal?.verdict === 'bet' ? proposal.bet : null;

    return (
        <section
            aria-label="Bet assistant"
            className="mb-6 space-y-3 rounded-lg border border-[var(--btn-accent)]/30 p-4"
        >
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h3 className="text-lg font-semibold">Bet assistant</h3>
                    <p className={`text-sm ${muted}`}>
                        Describe a game, a market or an angle. The assistant
                        checks current odds and proposes one bet, or none.
                        Nothing is saved until you review it in the bet form.
                    </p>
                </div>
                <button
                    type="button"
                    className="btn btn--outline min-h-0 px-3 py-1 text-xs"
                    onClick={() => {
                        stop();
                        onClose();
                    }}
                >
                    Close
                </button>
            </div>

            <div className="flex flex-col">
                <label htmlFor={briefId} className="mb-1 text-sm">
                    Brief
                </label>
                <textarea
                    id={briefId}
                    className="form-input w-full"
                    rows={3}
                    maxLength={MAX_BRIEF_CHARS}
                    placeholder="e.g. Sunday's NFL early games: any moneyline or spread edge at my books? $500 bankroll."
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    disabled={running}
                />
            </div>

            <div className="flex gap-2">
                {running ? (
                    <button
                        type="button"
                        className="btn btn--outline"
                        onClick={stop}
                    >
                        Stop
                    </button>
                ) : (
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={research}
                        disabled={!brief.trim()}
                    >
                        Research
                    </button>
                )}
            </div>

            {steps.length > 0 || running ? (
                <ol aria-live="polite" className={`space-y-1 text-sm ${muted}`}>
                    {steps.map((step, i) => (
                        // Steps only ever append, so the index is stable.
                        <li key={i}>{step}</li>
                    ))}
                    {running ? (
                        <li>{steps.length ? 'Working…' : 'Starting…'}</li>
                    ) : null}
                </ol>
            ) : null}

            {error ? (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            ) : null}

            {proposal && !bet ? (
                <div className="rounded border p-3 text-sm">
                    <p className="font-medium">No bet</p>
                    <p className="mt-1 whitespace-pre-wrap">
                        {proposal.summary}
                    </p>
                </div>
            ) : null}

            {answer && bet ? (
                <div className="space-y-3 rounded border p-3 text-sm">
                    <p className="whitespace-pre-wrap">
                        {answer.proposal.summary}
                    </p>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                        <dt className={muted}>Pick</dt>
                        <dd>
                            {bet.selection} ({marketLabel(bet.market)})
                        </dd>
                        <dt className={muted}>Event</dt>
                        <dd>
                            {bet.event}
                            {bet.league ? ` · ${bet.league}` : ''}
                        </dd>
                        <dt className={muted}>Price</dt>
                        <dd>
                            {formatAmericanOdds(bet.oddsAmerican)} at {bet.book}
                        </dd>
                        <dt className={muted}>Est. win prob.</dt>
                        <dd>{formatPercent(bet.estProb)}</dd>
                        <dt className={muted}>EV</dt>
                        <dd>
                            {formatRoi(
                                expectedValue(bet.estProb, bet.oddsAmerican),
                            )}{' '}
                            per unit
                        </dd>
                        <dt className={muted}>Stake</dt>
                        <dd>
                            {bet.stake
                                ? formatCurrency(bet.stake)
                                : 'Your call'}
                        </dd>
                    </dl>
                    {bet.legs.length ? (
                        <ul className="list-disc pl-5">
                            {bet.legs.map((leg) => (
                                <li key={`${leg.event}|${leg.selection}`}>
                                    {leg.selection} · {leg.event}
                                    {leg.oddsAmerican != null
                                        ? ` (${formatAmericanOdds(leg.oddsAmerican)})`
                                        : ''}
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    <p className="whitespace-pre-wrap">{bet.rationale}</p>
                    <p className={`text-xs ${muted}`}>
                        Proposed by {answer.model}. Check the price at the book
                        before you place it.
                    </p>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() =>
                                onUseDraft(proposalToDraft(bet, answer.model))
                            }
                        >
                            Review &amp; save
                        </button>
                        <button
                            type="button"
                            className="btn btn--outline"
                            onClick={() => setAnswer(null)}
                        >
                            Discard
                        </button>
                    </div>
                </div>
            ) : null}
        </section>
    );
}
