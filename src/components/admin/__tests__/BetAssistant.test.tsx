import { BetSource } from '@bryandebaun/mcp-client';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const runBetAssistant = vi.fn();
vi.mock('@/lib/ai/bet-client', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/ai/bet-client')>()),
    runBetAssistant: (...args: unknown[]) => runBetAssistant(...args),
}));

import { BetAssistantError } from '@/lib/ai/bet-client';
import BetAssistant from '../BetAssistant';

const bet = {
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
};

function setup() {
    const onUseDraft = vi.fn();
    const onClose = vi.fn();
    render(<BetAssistant onUseDraft={onUseDraft} onClose={onClose} />);
    return { onUseDraft, onClose };
}

async function research(brief: string) {
    fireEvent.change(screen.getByLabelText('Brief'), {
        target: { value: brief },
    });
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Research' }));
    });
}

beforeEach(() => runBetAssistant.mockReset());

describe('BetAssistant', () => {
    it('cannot research an empty brief', () => {
        setup();
        expect(screen.getByRole('button', { name: 'Research' })).toBeDisabled();
    });

    it('shows each lookup, then the proposal; Review & save hands over a draft', async () => {
        runBetAssistant.mockImplementationOnce(
            async (_brief: string, onStep: (s: string) => void) => {
                onStep('Scanning americanfootball_nfl for +EV prices');
                return {
                    proposal: {
                        verdict: 'bet',
                        summary: 'Bills ML at FanDuel.',
                        bet,
                    },
                    model: 'claude-opus-5-5',
                };
            },
        );
        const { onUseDraft } = setup();
        await research('Sunday NFL');

        expect(runBetAssistant).toHaveBeenCalledWith(
            'Sunday NFL',
            expect.any(Function),
            expect.any(AbortSignal),
        );
        expect(
            screen.getByText('Scanning americanfootball_nfl for +EV prices'),
        ).toBeInTheDocument();
        expect(screen.getByText('Bills ML at FanDuel.')).toBeInTheDocument();
        expect(screen.getByText('+130 at FanDuel')).toBeInTheDocument();
        expect(screen.getByText('47.0%')).toBeInTheDocument();
        expect(screen.getByText('+8.1% per unit')).toBeInTheDocument();
        expect(screen.getByText('Your call')).toBeInTheDocument();

        // Nothing is saved from here: the draft goes to the bet form.
        fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));
        expect(onUseDraft).toHaveBeenCalledWith(
            expect.objectContaining({
                selection: 'Bills ML',
                source: BetSource.AI_ASSISTED,
                aiModel: 'claude-opus-5-5',
                aiEstProb: 0.47,
                aiEV: 0.081,
                stake: undefined,
            }),
        );
    });

    it('shows a no-bet answer without a save button', async () => {
        runBetAssistant.mockResolvedValueOnce({
            proposal: {
                verdict: 'no_bet',
                summary: 'Nothing clears 2% at your books.',
            },
            model: 'claude-opus-5-5',
        });
        setup();
        await research('EPL');
        expect(screen.getByText('No bet')).toBeInTheDocument();
        expect(
            screen.getByText('Nothing clears 2% at your books.'),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: 'Review & save' }),
        ).toBeNull();
    });

    it('shows the error the run ended with', async () => {
        runBetAssistant.mockRejectedValueOnce(
            new BetAssistantError(
                'The bet assistant is busy. Try again in a minute.',
            ),
        );
        setup();
        await research('NFL');
        expect(screen.getByRole('alert')).toHaveTextContent(
            'The bet assistant is busy. Try again in a minute.',
        );
    });

    it('can be stopped while it runs, and closed', async () => {
        let signal: AbortSignal | undefined;
        runBetAssistant.mockImplementationOnce(
            (_b: string, _s: unknown, sig: AbortSignal) => {
                signal = sig;
                return new Promise(() => {});
            },
        );
        const { onClose } = setup();
        await research('NFL');
        fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
        expect(signal?.aborted).toBe(true);
        expect(
            screen.getByRole('button', { name: 'Research' }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalled();
    });
});
