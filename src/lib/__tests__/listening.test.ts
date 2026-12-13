import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchListening, timeAgo } from '@/lib/listening';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('fetchListening', () => {
    it('normalises a partial body', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(JSON.stringify({}))),
        );
        expect(await fetchListening()).toEqual({
            nowPlaying: null,
            recent: [],
            liked: [],
        });
    });

    it('throws on an error status so the query stays empty', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response('', { status: 503 })),
        );
        await expect(fetchListening()).rejects.toThrow('now-playing 503');
    });
});

describe('timeAgo', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    it.each([
        [20_000, 'just now'],
        [12 * MIN, '12 minutes ago'],
        [3 * 60 * MIN, '3 hours ago'],
        [DAY + 60 * MIN, 'yesterday'],
        [9 * DAY, 'last week'],
    ])('%i ms ago reads "%s"', (ms, text) => {
        expect(timeAgo(new Date(now - ms).toISOString(), now)).toBe(text);
    });
});
