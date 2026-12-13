import { BetMarket, BetSource } from '@bryandebaun/mcp-client';
import { describe, expect, it } from 'vitest';
import {
    BET_PROPOSAL_SCHEMA,
    expectedValue,
    parseBetProposal,
    proposalToDraft,
    PROPOSAL_BOOKS,
} from '../bet-proposal';

const bet = {
    sport: 'American Football',
    league: 'NFL',
    event: 'Bills @ Chiefs',
    market: 'moneyline',
    selection: 'Bills ML',
    line: null,
    oddsAmerican: 130,
    book: 'FanDuel',
    stake: 25,
    estProb: 0.47,
    rationale: 'FanDuel is +130 against a 47% consensus.',
    legs: [],
};

describe('parseBetProposal', () => {
    it('accepts a complete bet', () => {
        const p = parseBetProposal({
            verdict: 'bet',
            summary: 'Bills ML.',
            bet,
        });
        expect(p).toMatchObject({
            verdict: 'bet',
            bet: { market: BetMarket.Moneyline, oddsAmerican: 130, stake: 25 },
        });
    });

    it('accepts no bet, ignoring any bet sent with it', () => {
        expect(
            parseBetProposal({
                verdict: 'no_bet',
                summary: 'Nothing clears 2%.',
                bet,
            }),
        ).toEqual({ verdict: 'no_bet', summary: 'Nothing clears 2%.' });
    });

    it.each([
        ['a price between -100 and +100', { oddsAmerican: 50 }],
        ['a certain win', { estProb: 1 }],
        ['an impossible one', { estProb: 0 }],
        ['a book Bryan does not use', { book: 'Bovada' }],
        ['an unknown market', { market: 'futures' }],
        ['no rationale', { rationale: '  ' }],
    ])('rejects %s', (_label, change) => {
        expect(
            parseBetProposal({
                verdict: 'bet',
                summary: 's',
                bet: { ...bet, ...change },
            }),
        ).toBeNull();
    });

    it('rejects a bet verdict without a bet, and an unknown verdict', () => {
        expect(
            parseBetProposal({ verdict: 'bet', summary: 's', bet: null }),
        ).toBeNull();
        expect(
            parseBetProposal({ verdict: 'maybe', summary: 's', bet }),
        ).toBeNull();
        expect(parseBetProposal('{"verdict":"bet"}')).toBeNull();
    });

    it('drops a stake that is not positive', () => {
        const p = parseBetProposal({
            verdict: 'bet',
            summary: 's',
            bet: { ...bet, stake: 0 },
        });
        expect(p?.verdict === 'bet' && p.bet.stake).toBeNull();
    });

    it('needs two good legs for a parlay, and ignores legs otherwise', () => {
        const leg = {
            event: 'A @ B',
            selection: 'A ML',
            oddsAmerican: -150,
            line: null,
        };
        const parlay = { ...bet, market: 'parlay', oddsAmerican: 260 };
        expect(
            parseBetProposal({
                verdict: 'bet',
                summary: 's',
                bet: { ...parlay, legs: [leg] },
            }),
        ).toBeNull();
        const two = parseBetProposal({
            verdict: 'bet',
            summary: 's',
            bet: {
                ...parlay,
                legs: [leg, { ...leg, selection: 'B +3', oddsAmerican: 40 }],
            },
        });
        expect(
            two?.verdict === 'bet' && two.bet.legs[1].oddsAmerican,
        ).toBeNull();
        const single = parseBetProposal({
            verdict: 'bet',
            summary: 's',
            bet: { ...bet, legs: [leg, leg] },
        });
        expect(single?.verdict === 'bet' && single.bet.legs).toEqual([]);
    });
});

describe('expectedValue', () => {
    it('is p × decimal − 1', () => {
        expect(expectedValue(0.5, 100)).toBeCloseTo(0);
        expect(expectedValue(0.47, 130)).toBeCloseTo(0.081);
        expect(expectedValue(0.5, -110)).toBeCloseTo(-0.0455, 3);
    });
});

describe('proposalToDraft', () => {
    it('is an AI-assisted bet with the model, probability and computed EV', () => {
        const p = parseBetProposal({ verdict: 'bet', summary: 's', bet });
        if (p?.verdict !== 'bet') throw new Error('expected a bet');
        expect(proposalToDraft(p.bet, 'claude-opus-5-5')).toEqual({
            sport: 'American Football',
            league: 'NFL',
            event: 'Bills @ Chiefs',
            market: BetMarket.Moneyline,
            selection: 'Bills ML',
            line: undefined,
            oddsAmerican: 130,
            stake: 25,
            book: 'FanDuel',
            source: BetSource.AI_ASSISTED,
            aiModel: 'claude-opus-5-5',
            aiRationale: 'FanDuel is +130 against a 47% consensus.',
            aiEstProb: 0.47,
            aiEV: 0.081,
            legs: undefined,
        });
    });

    it('leaves the stake open when none was suggested', () => {
        const p = parseBetProposal({
            verdict: 'bet',
            summary: 's',
            bet: { ...bet, stake: null },
        });
        if (p?.verdict !== 'bet') throw new Error('expected a bet');
        expect(proposalToDraft(p.bet, 'm').stake).toBeUndefined();
    });
});

describe('BET_PROPOSAL_SCHEMA', () => {
    it('offers only the admin books, and requires every key (structured outputs)', () => {
        const betSchema = BET_PROPOSAL_SCHEMA.properties.bet.anyOf[0] as {
            required: string[];
            properties: Record<string, unknown>;
        };
        expect(betSchema.properties.book).toEqual({
            type: 'string',
            enum: PROPOSAL_BOOKS,
        });
        expect([...betSchema.required].sort()).toEqual(
            Object.keys(betSchema.properties).sort(),
        );
    });
});
