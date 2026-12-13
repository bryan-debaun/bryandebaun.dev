import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/logger', () => ({
    logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import type { McpApi } from '@/lib/admin-api';
import {
    BET_TOOLS,
    describeToolCall,
    MAX_RESULT_CHARS,
    runBetTool,
} from '../bet-tools';

const api = {
    listOddsSports: vi.fn(),
    listOddsEvents: vi.fn(),
    getSportOdds: vi.fn(),
    getEventOdds: vi.fn(),
    getOddsScores: vi.fn(),
    findPositiveEv: vi.fn(),
    findArbitrage: vi.fn(),
    devig: vi.fn(),
    buildParlay: vi.fn(),
};
const odds = api as unknown as McpApi['api'];
const ok = (data: unknown) => Promise.resolve({ data });
const httpError = (status: number) =>
    Object.assign(new Error(`Request failed with status code ${status}`), {
        response: { status },
    });

beforeEach(() => vi.clearAllMocks());

describe('BET_TOOLS', () => {
    it('are strict, closed schemas with a description each', () => {
        for (const tool of BET_TOOLS) {
            expect(tool.strict).toBe(true);
            expect(tool.description).toBeTruthy();
            expect(tool.input_schema).toMatchObject({
                type: 'object',
                additionalProperties: false,
            });
        }
    });

    it('cover only the read-only odds routes: no tool writes', () => {
        expect(BET_TOOLS.map((t) => t.name).sort()).toEqual([
            'build_parlay',
            'devig',
            'find_arbitrage',
            'find_positive_ev',
            'get_odds',
            'get_scores',
            'list_events',
            'list_sports',
        ]);
    });
});

describe('runBetTool', () => {
    it('lists active sports, trimmed to what picks a key', async () => {
        api.listOddsSports.mockReturnValue(
            ok({
                count: 2,
                sports: [
                    {
                        key: 'americanfootball_nfl',
                        title: 'NFL',
                        group: 'American Football',
                        active: true,
                        description: 'd',
                        has_outcomes: false,
                    },
                    {
                        key: 'cricket_test',
                        title: 'Test',
                        group: 'Cricket',
                        active: false,
                        description: 'd',
                        has_outcomes: false,
                    },
                ],
            }),
        );
        const out = await runBetTool('list_sports', {}, odds);
        expect(out).toEqual({
            content: JSON.stringify([
                {
                    key: 'americanfootball_nfl',
                    title: 'NFL',
                    group: 'American Football',
                },
            ]),
            isError: false,
        });
    });

    it('prices one event when given an id, the slate otherwise', async () => {
        api.getEventOdds.mockReturnValue(ok({ eventId: 'abc' }));
        api.getSportOdds.mockReturnValue(ok({ count: 0, events: [] }));
        await runBetTool(
            'get_odds',
            {
                sport: 'americanfootball_nfl',
                event_id: 'abc123',
                markets: 'h2h,spreads',
            },
            odds,
        );
        expect(api.getEventOdds).toHaveBeenCalledWith(
            'americanfootball_nfl',
            'abc123',
            {
                markets: 'h2h,spreads',
                regions: undefined,
            },
        );
        await runBetTool('get_odds', { sport: 'americanfootball_nfl' }, odds);
        expect(api.getSportOdds).toHaveBeenCalledWith('americanfootball_nfl', {
            markets: undefined,
            regions: undefined,
        });
    });

    it('maps snake_case inputs to the client', async () => {
        api.devig.mockReturnValue(ok({ fairProbs: [0.5, 0.5] }));
        api.buildParlay.mockReturnValue(ok({ legCount: 2 }));
        api.getOddsScores.mockReturnValue(ok({ count: 0, scores: [] }));
        await runBetTool('devig', { odds_american: [-110, -110] }, odds);
        expect(api.devig).toHaveBeenCalledWith({ oddsAmerican: [-110, -110] });
        await runBetTool(
            'build_parlay',
            {
                legs: [
                    { odds_american: 100, fair_prob: 0.5 },
                    { label: 'B', odds_american: -120 },
                ],
            },
            odds,
        );
        expect(api.buildParlay).toHaveBeenCalledWith({
            legs: [
                { label: undefined, oddsAmerican: 100, fairProb: 0.5 },
                { label: 'B', oddsAmerican: -120, fairProb: undefined },
            ],
        });
        await runBetTool(
            'get_scores',
            { sport: 'soccer_epl', days_from: 2 },
            odds,
        );
        expect(api.getOddsScores).toHaveBeenCalledWith('soccer_epl', {
            daysFrom: 2,
        });
    });

    it.each([
        [
            'a sport key that could alter the URL',
            'list_events',
            { sport: 'nfl/../x' },
        ],
        [
            'a malformed market list',
            'find_positive_ev',
            { sport: 'soccer_epl', markets: 'h2h&apiKey=x' },
        ],
        [
            'a bad event id',
            'get_odds',
            { sport: 'soccer_epl', event_id: '../1' },
        ],
        [
            'days_from out of range',
            'get_scores',
            { sport: 'soccer_epl', days_from: 9 },
        ],
        ['a price inside ±100', 'devig', { odds_american: [-110, 50] }],
        ['a one-outcome market', 'devig', { odds_american: [-110] }],
        [
            'a fair probability above 1',
            'build_parlay',
            {
                legs: [
                    { odds_american: 100, fair_prob: 2 },
                    { odds_american: 100 },
                ],
            },
        ],
        ['an unknown tool', 'create_bet', {}],
    ])('refuses %s without calling the server', async (_label, name, input) => {
        const out = await runBetTool(name, input, odds);
        expect(out.isError).toBe(true);
        for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled();
    });

    it.each([
        [404, /Unknown sport or event/],
        [400, /rejected those parameters/],
        [503, /not configured/],
        [502, /failed/],
    ])(
        'turns an upstream %i into a message for the model',
        async (status, message) => {
            api.listOddsEvents.mockRejectedValue(httpError(status));
            const out = await runBetTool(
                'list_events',
                { sport: 'soccer_epl' },
                odds,
            );
            expect(out.isError).toBe(true);
            expect(out.content).toMatch(message);
        },
    );

    it('cuts a long result and says so', async () => {
        api.getSportOdds.mockReturnValue(
            ok({ blob: 'x'.repeat(MAX_RESULT_CHARS * 2) }),
        );
        const out = await runBetTool('get_odds', { sport: 'soccer_epl' }, odds);
        expect(out.isError).toBe(false);
        expect(out.content.length).toBeLessThan(MAX_RESULT_CHARS + 200);
        expect(out.content).toMatch(/Cut off: \d+ more characters/);
    });
});

describe('describeToolCall', () => {
    it('says what is being looked up', () => {
        expect(
            describeToolCall('find_positive_ev', { sport: 'soccer_epl' }),
        ).toBe('Scanning soccer_epl for +EV prices');
        expect(
            describeToolCall('get_odds', {
                sport: 'soccer_epl',
                event_id: 'a',
            }),
        ).toBe('Pricing one soccer_epl event');
        expect(describeToolCall('mystery', null)).toBe('Calling mystery');
    });
});
