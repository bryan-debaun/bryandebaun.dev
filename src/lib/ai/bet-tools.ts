import 'server-only';
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { McpApi } from '@/lib/admin-api';
import { unwrapApiResponse } from '@/lib/api-response';
import { logger } from '@/lib/logger';
import { upstreamStatusOf } from '@/lib/upstream-error';

/**
 * The bet assistant's tools (#104): the MCP server's read-only odds routes
 * (mcp-server#259), offered to Claude as its own client tools. The website
 * calls them server-side with the gateway key, so no credential ever goes to
 * Anthropic, and none of these can write: saving a bet is the admin's job,
 * through the bet form.
 */

/** What a tool call hands back to the model. */
export interface ToolOutcome {
    content: string;
    isError: boolean;
}

/** Longest tool result passed to the model; a full slate can be large. */
export const MAX_RESULT_CHARS = 40_000;

const SPORT = {
    type: 'string',
    description:
        'Sport key from list_sports, e.g. "americanfootball_nfl", "soccer_epl", "basketball_nba".',
} as const;
const MARKETS = {
    type: 'string',
    description:
        'Comma-separated market keys, e.g. "h2h", "h2h,spreads,totals". Default "h2h".',
} as const;
const REGIONS = {
    type: 'string',
    description: 'Comma-separated region keys. Default "us".',
} as const;

const object = (
    properties: Record<string, unknown>,
    required: string[] = [],
) => ({
    type: 'object' as const,
    additionalProperties: false,
    properties,
    required,
});

export const BET_TOOLS: BetaTool[] = [
    {
        name: 'list_sports',
        description:
            'List in-season sports and their keys. Start here when the brief names a sport or league but not its key.',
        strict: true,
        input_schema: object({}),
    },
    {
        name: 'list_events',
        description:
            'List upcoming events for a sport: ids, teams and start times (UTC). No prices.',
        strict: true,
        input_schema: object({ sport: SPORT }, ['sport']),
    },
    {
        name: 'get_odds',
        description:
            'Current prices across books, in American odds. Without event_id: every upcoming event in the sport. With event_id: one event, which also supports richer markets and props. Prefer one event when you know the game; a whole slate is large.',
        strict: true,
        input_schema: object(
            {
                sport: SPORT,
                event_id: {
                    type: 'string',
                    description: 'An event id from list_events.',
                },
                markets: MARKETS,
                regions: REGIONS,
            },
            ['sport'],
        ),
    },
    {
        name: 'get_scores',
        description:
            'Live and upcoming scores; days_from (1 to 3) adds games completed in the last N days. Useful for recent form.',
        strict: true,
        input_schema: object(
            {
                sport: SPORT,
                days_from: {
                    type: 'integer',
                    description:
                        'Include completed games from the last 1 to 3 days.',
                },
            },
            ['sport'],
        ),
    },
    {
        name: 'find_positive_ev',
        description:
            'Prices that beat the no-vig consensus across books (positive expected value), best first. Each result carries the book, the price, the consensus fair probability and the EV per unit staked. The main tool for finding an edge.',
        strict: true,
        input_schema: object(
            {
                sport: SPORT,
                markets: MARKETS,
                regions: REGIONS,
                threshold: {
                    type: 'number',
                    description:
                        'Minimum EV per unit to report. Default 0.02 (+2%).',
                },
            },
            ['sport'],
        ),
    },
    {
        name: 'find_arbitrage',
        description:
            'Cross-book arbitrage on moneyline (h2h) markets: outcome sets whose best prices sum to under 100% implied.',
        strict: true,
        input_schema: object(
            { sport: SPORT, markets: MARKETS, regions: REGIONS },
            ['sport'],
        ),
    },
    {
        name: 'devig',
        description:
            "Strip the vig from ONE market's prices (every outcome of it, from one book): fair probabilities and the book's hold.",
        strict: true,
        input_schema: object(
            {
                odds_american: {
                    type: 'array',
                    items: { type: 'integer' },
                    description:
                        'All outcomes of one market, e.g. [-110, -110].',
                },
            },
            ['odds_american'],
        ),
    },
    {
        name: 'build_parlay',
        description:
            'Combine two or more legs into a parlay: combined American and decimal odds, implied probability, and EV when every leg has a fair probability.',
        strict: true,
        input_schema: object(
            {
                legs: {
                    type: 'array',
                    items: object(
                        {
                            label: { type: 'string' },
                            odds_american: { type: 'integer' },
                            fair_prob: {
                                type: 'number',
                                description: 'Fair win probability, 0 to 1.',
                            },
                        },
                        ['odds_american'],
                    ),
                },
            },
            ['legs'],
        ),
    },
];

// --- Input checks -----------------------------------------------------------
// The same rules the MCP server applies, so a bad call fails here with a
// message the model can act on.

class BadInput extends Error {}

const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);

function input(raw: unknown): Record<string, unknown> {
    if (!isRecord(raw)) throw new BadInput('Input must be an object.');
    return raw;
}

function sportKey(v: unknown): string {
    if (typeof v === 'string' && /^[a-z0-9_]+$/.test(v)) return v;
    throw new BadInput('sport must be a key from list_sports.');
}

function optionalList(v: unknown, field: string): string | undefined {
    if (v === undefined || v === null) return undefined;
    if (typeof v === 'string' && /^[a-z0-9_]+(,[a-z0-9_]+)*$/.test(v)) return v;
    throw new BadInput(
        `${field} must be comma-separated keys like "h2h,spreads".`,
    );
}

function american(v: unknown, field: string): number {
    if (typeof v === 'number' && Number.isFinite(v) && (v <= -100 || v >= 100))
        return v;
    throw new BadInput(
        `${field} must be American odds: -100 or below, +100 or above.`,
    );
}

/** A short line for the admin saying what the assistant is looking up. */
export function describeToolCall(name: string, raw: unknown): string {
    const args = isRecord(raw) ? raw : {};
    const sport = typeof args.sport === 'string' ? args.sport : 'a sport';
    switch (name) {
        case 'list_sports':
            return 'Listing in-season sports';
        case 'list_events':
            return `Listing ${sport} events`;
        case 'get_odds':
            return args.event_id
                ? `Pricing one ${sport} event`
                : `Pricing the ${sport} slate`;
        case 'get_scores':
            return `Checking ${sport} scores`;
        case 'find_positive_ev':
            return `Scanning ${sport} for +EV prices`;
        case 'find_arbitrage':
            return `Scanning ${sport} for arbitrage`;
        case 'devig':
            return 'Removing the vig from a market';
        case 'build_parlay':
            return 'Pricing a parlay';
        default:
            return `Calling ${name}`;
    }
}

async function call(
    name: string,
    raw: unknown,
    api: McpApi['api'],
): Promise<unknown> {
    const args = input(raw);
    const scope = () => ({
        markets: optionalList(args.markets, 'markets'),
        regions: optionalList(args.regions, 'regions'),
    });

    switch (name) {
        case 'list_sports': {
            const { sports } = unwrapApiResponse<{
                sports: {
                    key: string;
                    title: string;
                    group: string;
                    active: boolean;
                }[];
            }>(await api.listOddsSports());
            // Only what the model needs to pick a key.
            return sports
                .filter((s) => s.active)
                .map(({ key, title, group }) => ({ key, title, group }));
        }
        case 'list_events':
            return unwrapApiResponse(
                await api.listOddsEvents(sportKey(args.sport)),
            );
        case 'get_odds': {
            const sport = sportKey(args.sport);
            if (args.event_id === undefined || args.event_id === null) {
                return unwrapApiResponse(
                    await api.getSportOdds(sport, scope()),
                );
            }
            if (
                typeof args.event_id !== 'string' ||
                !/^[A-Za-z0-9]+$/.test(args.event_id)
            ) {
                throw new BadInput('event_id must be an id from list_events.');
            }
            return unwrapApiResponse(
                await api.getEventOdds(sport, args.event_id, scope()),
            );
        }
        case 'get_scores': {
            const days = args.days_from;
            if (
                days !== undefined &&
                days !== null &&
                !(
                    Number.isInteger(days) &&
                    Number(days) >= 1 &&
                    Number(days) <= 3
                )
            ) {
                throw new BadInput('days_from must be 1, 2 or 3.');
            }
            return unwrapApiResponse(
                await api.getOddsScores(sportKey(args.sport), {
                    daysFrom: typeof days === 'number' ? days : undefined,
                }),
            );
        }
        case 'find_positive_ev': {
            const t = args.threshold;
            if (
                t !== undefined &&
                t !== null &&
                !(typeof t === 'number' && Number.isFinite(t))
            ) {
                throw new BadInput('threshold must be a number, e.g. 0.02.');
            }
            return unwrapApiResponse(
                await api.findPositiveEv(sportKey(args.sport), {
                    ...scope(),
                    threshold: typeof t === 'number' ? t : undefined,
                }),
            );
        }
        case 'find_arbitrage':
            return unwrapApiResponse(
                await api.findArbitrage(sportKey(args.sport), scope()),
            );
        case 'devig': {
            const odds = args.odds_american;
            if (!Array.isArray(odds) || odds.length < 2) {
                throw new BadInput(
                    'odds_american needs every outcome of one market (two or more).',
                );
            }
            return unwrapApiResponse(
                await api.devig({
                    oddsAmerican: odds.map((o, i) =>
                        american(o, `odds_american[${i}]`),
                    ),
                }),
            );
        }
        case 'build_parlay': {
            const legs = args.legs;
            if (!Array.isArray(legs) || legs.length < 2) {
                throw new BadInput('A parlay needs two or more legs.');
            }
            return unwrapApiResponse(
                await api.buildParlay({
                    legs: legs.map((leg, i) => {
                        const l = input(leg);
                        const fair = l.fair_prob;
                        if (
                            fair !== undefined &&
                            fair !== null &&
                            !(
                                typeof fair === 'number' &&
                                fair >= 0 &&
                                fair <= 1
                            )
                        ) {
                            throw new BadInput(
                                `legs[${i}].fair_prob must be between 0 and 1.`,
                            );
                        }
                        return {
                            label:
                                typeof l.label === 'string'
                                    ? l.label
                                    : undefined,
                            oddsAmerican: american(
                                l.odds_american,
                                `legs[${i}].odds_american`,
                            ),
                            fairProb:
                                typeof fair === 'number' ? fair : undefined,
                        };
                    }),
                }),
            );
        }
        default:
            throw new BadInput(`There is no tool named ${name}.`);
    }
}

/** Why an odds call failed, in words the model can act on. */
function upstreamMessage(err: unknown): string {
    switch (upstreamStatusOf(err)) {
        case 400:
            return 'The odds service rejected those parameters. Check the keys and try again.';
        case 404:
            return 'Unknown sport or event. Check the key with list_sports or list_events.';
        case 503:
            return 'Odds data is not available right now (the odds service is not configured). Do not retry.';
        default:
            return 'The odds service failed. You may retry once.';
    }
}

/**
 * Run one tool call. Never throws: a bad input or a failed lookup comes back
 * as an error result for the model to work around. A long result is cut at
 * {@link MAX_RESULT_CHARS}, with a note saying so.
 */
export async function runBetTool(
    name: string,
    raw: unknown,
    api: McpApi['api'],
): Promise<ToolOutcome> {
    try {
        const content = JSON.stringify(await call(name, raw, api));
        if (content.length <= MAX_RESULT_CHARS) {
            return { content, isError: false };
        }
        return {
            content: `${content.slice(0, MAX_RESULT_CHARS)}\n[Cut off: ${content.length - MAX_RESULT_CHARS} more characters. Narrow the request: one event with event_id, or fewer markets.]`,
            isError: false,
        };
    } catch (err) {
        if (err instanceof BadInput)
            return { content: err.message, isError: true };
        logger.warn('ai: odds tool failed', {
            tool: name,
            upstreamStatus: upstreamStatusOf(err),
        });
        return { content: upstreamMessage(err), isError: true };
    }
}
