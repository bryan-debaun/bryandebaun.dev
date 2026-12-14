import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    applyPlan,
    placementPlan,
    reviewSeries,
    sharedPosition,
} from '../series';

const S = 7;

describe('placementPlan', () => {
    it('adds entries with their series and position in one write', () => {
        const plan = placementPlan(
            S,
            [{ id: 1 }, { id: 2, seriesId: 3 }],
            [
                { id: 1, position: 1 },
                { id: 2, position: null },
            ],
        );
        expect(plan.first).toEqual([]);
        expect(plan.second).toEqual([
            { id: 1, placement: { seriesId: S, seriesPosition: 1 } },
            { id: 2, placement: { seriesId: S, seriesPosition: null } },
        ]);
    });

    it('takes removed entries out in the first round', () => {
        const plan = placementPlan(
            S,
            [{ id: 1, seriesId: S, seriesPosition: 1 }],
            [],
        );
        expect(plan.first).toEqual([
            { id: 1, placement: { seriesId: null, seriesPosition: null } },
        ]);
        expect(plan.second).toEqual([]);
    });

    it('swaps two positions in two rounds, so they never collide', () => {
        const plan = placementPlan(
            S,
            [
                { id: 1, seriesId: S, seriesPosition: 1 },
                { id: 2, seriesId: S, seriesPosition: 2 },
            ],
            [
                { id: 1, position: 2 },
                { id: 2, position: 1 },
            ],
        );
        expect(plan.first).toEqual([
            { id: 1, placement: { seriesPosition: null } },
            { id: 2, placement: { seriesPosition: null } },
        ]);
        expect(plan.second).toEqual([
            { id: 1, placement: { seriesPosition: 2 } },
            { id: 2, placement: { seriesPosition: 1 } },
        ]);
    });

    it('leaves unchanged entries and other series alone', () => {
        const plan = placementPlan(
            S,
            [
                { id: 1, seriesId: S, seriesPosition: 1 },
                { id: 2, seriesId: 3, seriesPosition: 1 },
                { id: 3, seriesId: S },
            ],
            [
                { id: 1, position: 1 },
                { id: 3, position: null },
            ],
        );
        expect(plan).toEqual({ first: [], second: [] });
    });

    it('positions an unpositioned entry, and unpositions one', () => {
        const plan = placementPlan(
            S,
            [
                { id: 1, seriesId: S },
                { id: 2, seriesId: S, seriesPosition: 4 },
            ],
            [
                { id: 1, position: 2 },
                { id: 2, position: null },
            ],
        );
        expect(plan.first).toEqual([
            { id: 2, placement: { seriesPosition: null } },
        ]);
        expect(plan.second).toEqual([
            { id: 1, placement: { seriesPosition: 2 } },
        ]);
    });
});

describe('sharedPosition', () => {
    it('finds a position two entries share, ignoring blanks', () => {
        expect(
            sharedPosition([
                { id: 1, position: null },
                { id: 2, position: null },
                { id: 3, position: 1 },
            ]),
        ).toBeNull();
        expect(
            sharedPosition([
                { id: 1, position: 2 },
                { id: 2, position: 2 },
            ]),
        ).toBe(2);
    });
});

describe('writes', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('applies the first round before the second', async () => {
        const calls: string[] = [];
        let release: () => void = () => {};
        const held = new Promise<void>((r) => {
            release = r;
        });
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string, init: RequestInit) => {
                calls.push(`${url} ${init.body}`);
                if (calls.length === 1) await held;
                return new Response(null, { status: 200 });
            }),
        );
        const done = applyPlan('books', {
            first: [{ id: 1, placement: { seriesPosition: null } }],
            second: [{ id: 2, placement: { seriesPosition: 1 } }],
        });
        await Promise.resolve();
        expect(calls).toHaveLength(1);
        release();
        await done;
        expect(calls).toEqual([
            '/api/admin/books/1 {"seriesPosition":null}',
            '/api/admin/books/2 {"seriesPosition":1}',
        ]);
    });

    it("throws the route's error message", async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(JSON.stringify({ error: 'Nope' }), {
                        status: 400,
                    }),
            ),
        );
        await expect(reviewSeries(1, { rating: 3 })).rejects.toThrow('Nope');
    });
});
