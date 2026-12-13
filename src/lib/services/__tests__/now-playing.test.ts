import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const api = { nowPlaying: vi.fn() };
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api }) }));

import { getNowPlaying, STALE_AFTER_MS } from '../now-playing';

const NOW = Date.parse('2026-12-13T12:00:00Z');
const at = (msAgo: number) => new Date(NOW - msAgo).toISOString();

const state = (over: Record<string, unknown> = {}) => ({
    data: {
        source: 'spotify',
        timestamp: at(10_000),
        is_playing: true,
        progress_ms: 1000,
        track: {
            id: 't1',
            title: 'Teardrop',
            artists: ['Massive Attack'],
            album: 'Mezzanine',
            duration_ms: 330_000,
        },
        device: { name: "Bryan's laptop", volume_percent: 40 },
        ...over,
    },
});

afterEach(() => {
    vi.resetAllMocks();
});

describe('getNowPlaying', () => {
    it('returns the track and nothing else (no device, no volume)', async () => {
        api.nowPlaying.mockResolvedValue(state());
        await expect(getNowPlaying(NOW)).resolves.toEqual({
            title: 'Teardrop',
            artists: ['Massive Attack'],
            album: 'Mezzanine',
        });
    });

    it.each([
        ['nothing is playing', { is_playing: false }],
        ['there is no track', { track: null }],
        ['the state is stale', { timestamp: at(STALE_AFTER_MS + 1) }],
        ['the timestamp is unreadable', { timestamp: 'not a date' }],
    ])('returns null when %s', async (_why, over) => {
        api.nowPlaying.mockResolvedValue(state(over));
        await expect(getNowPlaying(NOW)).resolves.toBeNull();
    });

    it('throws an UpstreamError with the upstream status when the read fails', async () => {
        api.nowPlaying.mockRejectedValue(
            Object.assign(new Error('nope'), { response: { status: 503 } }),
        );
        await expect(getNowPlaying(NOW)).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 503,
        });
    });

    it('treats a response of the wrong shape as a failure', async () => {
        api.nowPlaying.mockResolvedValue({ data: '<html>challenge</html>' });
        await expect(getNowPlaying(NOW)).rejects.toMatchObject({
            name: 'UpstreamError',
        });
    });
});
