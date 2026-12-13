import {
    BetMarket,
    BetSource,
    type BetLeg,
    type CreateBetRequest,
} from '@bryandebaun/mcp-client';
import { americanToDecimal, BOOK_OPTIONS } from '@/lib/bets';

/**
 * The bet assistant's answer (#104): what the model returns as structured
 * output, how it is checked, and how it becomes a draft for the bet form.
 * Pure and shared: the server validates the model's output with
 * {@link parseBetProposal}, and the browser re-validates what the stream
 * delivers with the same function before prefilling the form.
 */

/** The books the admin actually bets at: the only prices worth proposing. */
export const PROPOSAL_BOOKS = BOOK_OPTIONS.map((b) => b.value);

const MARKETS = Object.values(BetMarket);

export interface ProposedLeg {
    event: string;
    selection: string;
    oddsAmerican: number | null;
    line: number | null;
}

export interface ProposedBet {
    sport: string;
    league: string | null;
    event: string;
    market: BetMarket;
    selection: string;
    line: number | null;
    oddsAmerican: number;
    book: string;
    /** Suggested stake in dollars, when the brief gives enough to size one. */
    stake: number | null;
    /** The model's estimated win probability for the bet as a whole (0–1). */
    estProb: number;
    rationale: string;
    /** Parlay legs; empty for a single bet. */
    legs: ProposedLeg[];
}

export type BetProposal =
    | { verdict: 'bet'; summary: string; bet: ProposedBet }
    | { verdict: 'no_bet'; summary: string };

/** A required value that may be null (structured outputs need every key). */
const nullable = (schema: Record<string, unknown>) => ({
    anyOf: [schema, { type: 'null' }],
});

const LEG_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['event', 'selection', 'oddsAmerican', 'line'],
    properties: {
        event: { type: 'string' },
        selection: { type: 'string' },
        oddsAmerican: nullable({ type: 'integer' }),
        line: nullable({ type: 'number' }),
    },
};

const BET_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: [
        'sport',
        'league',
        'event',
        'market',
        'selection',
        'line',
        'oddsAmerican',
        'book',
        'stake',
        'estProb',
        'rationale',
        'legs',
    ],
    properties: {
        sport: {
            type: 'string',
            description:
                'Display name of the sport, e.g. "Soccer", "American Football", "Basketball".',
        },
        league: nullable({ type: 'string', description: 'e.g. "NFL", "EPL"' }),
        event: {
            type: 'string',
            description:
                'The game as "Away @ Home" (or "Team A vs Team B"); for a parlay, a short name for the slip.',
        },
        market: { type: 'string', enum: MARKETS },
        selection: {
            type: 'string',
            description:
                'What is bet, e.g. "Chiefs ML", "Over 47.5", "Lakers -3.5".',
        },
        line: nullable({
            type: 'number',
            description: 'The spread or total line; null for moneylines.',
        }),
        oddsAmerican: {
            type: 'integer',
            description:
                'The price at the chosen book in American odds (combined price for a parlay).',
        },
        book: { type: 'string', enum: PROPOSAL_BOOKS },
        stake: nullable({
            type: 'number',
            description:
                'Suggested stake in dollars, only when the brief gives a bankroll, unit or amount.',
        }),
        estProb: {
            type: 'number',
            description:
                'Estimated probability (0 to 1) that the whole bet wins, normally the no-vig consensus.',
        },
        rationale: {
            type: 'string',
            description:
                'Plain text, a few sentences: the edge, the evidence from the tools, and the main risk.',
        },
        legs: { type: 'array', items: LEG_SCHEMA },
    },
};

/** The JSON schema the model's final answer must follow. */
export const BET_PROPOSAL_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['verdict', 'summary', 'bet'],
    properties: {
        verdict: { type: 'string', enum: ['bet', 'no_bet'] },
        summary: {
            type: 'string',
            description:
                'One to three plain sentences for the admin: the pick, or why there is none.',
        },
        bet: nullable(BET_SCHEMA),
    },
};

const MAX_TEXT = 4000;

const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);

const text = (v: unknown): string | null =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX_TEXT) : null;

const finite = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;

/** A real American price: -100 or below, +100 or above. */
const american = (v: unknown): number | null => {
    const n = finite(v);
    return n !== null && (n <= -100 || n >= 100) ? Math.round(n) : null;
};

function parseLeg(raw: unknown): ProposedLeg | null {
    if (!isRecord(raw)) return null;
    const event = text(raw.event);
    const selection = text(raw.selection);
    if (!event || !selection) return null;
    return {
        event,
        selection,
        oddsAmerican: american(raw.oddsAmerican),
        line: finite(raw.line),
    };
}

function parseBet(raw: unknown): ProposedBet | null {
    if (!isRecord(raw)) return null;
    const sport = text(raw.sport);
    const event = text(raw.event);
    const selection = text(raw.selection);
    const rationale = text(raw.rationale);
    const oddsAmerican = american(raw.oddsAmerican);
    const estProb = finite(raw.estProb);
    const market = MARKETS.find((m) => m === raw.market);
    const book = PROPOSAL_BOOKS.find((b) => b === raw.book);
    const stake = finite(raw.stake);
    if (
        !sport ||
        !event ||
        !selection ||
        !rationale ||
        oddsAmerican === null ||
        estProb === null ||
        estProb <= 0 ||
        estProb >= 1 ||
        !market ||
        !book
    ) {
        return null;
    }
    const legs =
        market === BetMarket.Parlay && Array.isArray(raw.legs)
            ? raw.legs.map(parseLeg)
            : [];
    if (legs.some((l) => l === null)) return null;
    if (market === BetMarket.Parlay && legs.length < 2) return null;
    return {
        sport,
        league: text(raw.league),
        event,
        market,
        selection,
        line: finite(raw.line),
        oddsAmerican,
        book,
        stake: stake !== null && stake > 0 ? stake : null,
        estProb,
        rationale,
        legs: legs.filter((l): l is ProposedLeg => l !== null),
    };
}

/**
 * Check a proposal, from the model or off the wire. `null` when it is not a
 * usable answer: a `bet` verdict needs a complete bet with a real price, a
 * probability strictly between 0 and 1, a known market, and one of the
 * admin's books.
 */
export function parseBetProposal(raw: unknown): BetProposal | null {
    if (!isRecord(raw)) return null;
    const summary = text(raw.summary);
    if (!summary) return null;
    if (raw.verdict === 'no_bet') return { verdict: 'no_bet', summary };
    if (raw.verdict !== 'bet') return null;
    const bet = parseBet(raw.bet);
    return bet ? { verdict: 'bet', summary, bet } : null;
}

/**
 * Expected value per unit staked: `p × decimal − 1`. Computed here rather than
 * taken from the model, so the stored EV always agrees with the price and the
 * probability next to it.
 */
export function expectedValue(estProb: number, oddsAmerican: number): number {
    const decimal = americanToDecimal(oddsAmerican) ?? 0;
    return estProb * decimal - 1;
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** A bet ready for the form: a create request whose stake may be left open. */
export type BetDraft = Omit<CreateBetRequest, 'stake'> & { stake?: number };

/**
 * The bet form's starting values for a proposal: an AI-assisted bet with the
 * model, rationale, probability and EV filled in. The admin reviews and edits
 * it; nothing is saved until they submit the form.
 */
export function proposalToDraft(bet: ProposedBet, model: string): BetDraft {
    const legs: BetLeg[] = bet.legs.map((l) => ({
        event: l.event,
        selection: l.selection,
        oddsAmerican: l.oddsAmerican ?? undefined,
        line: l.line ?? undefined,
    }));
    return {
        sport: bet.sport,
        league: bet.league ?? undefined,
        event: bet.event,
        market: bet.market,
        selection: bet.selection,
        line: bet.line ?? undefined,
        oddsAmerican: bet.oddsAmerican,
        // No suggestion leaves the form's stake empty for the admin to fill.
        stake: bet.stake ?? undefined,
        book: bet.book,
        source: BetSource.AI_ASSISTED,
        aiModel: model,
        aiRationale: bet.rationale,
        aiEstProb: round4(bet.estProb),
        aiEV: round4(expectedValue(bet.estProb, bet.oddsAmerican)),
        legs: legs.length ? legs : undefined,
    };
}
