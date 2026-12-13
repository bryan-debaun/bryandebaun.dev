import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const api = { nowPlaying: vi.fn() };
const request = vi.fn();
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api, request }) }));

import { getNowPlaying, getRecentTracks, STALE_AFTER_MS } from '../now-playing';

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
    vi.restoreAllMocks();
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

describe('getRecentTracks', () => {
    const item = (title: string, playedAt = '2026-12-13T11:00:00Z') => ({
        title,
        artists: ['A'],
        album: 'B',
        playedAt,
        context: { uri: 'spotify:playlist:secret' },
    });

    it('asks the server for five and keeps only the public fields', async () => {
        request.mockResolvedValue({
            data: { items: [item('One'), item('Two')] },
        });
        await expect(getRecentTracks()).resolves.toEqual([
            {
                title: 'One',
                artists: ['A'],
                album: 'B',
                playedAt: '2026-12-13T11:00:00Z',
            },
            {
                title: 'Two',
                artists: ['A'],
                album: 'B',
                playedAt: '2026-12-13T11:00:00Z',
            },
        ]);
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                path: '/api/spotify/recent',
                query: { limit: 5 },
                secure: true,
            }),
        );
    });

    it('drops malformed items and caps the list at the limit', async () => {
        request.mockResolvedValue({
            data: {
                items: [
                    item('Bad date', 'yesterday'),
                    { title: 'No artists' },
                    ...['1', '2', '3', '4', '5', '6'].map((n) => item(n)),
                ],
            },
        });
        const tracks = await getRecentTracks();
        expect(tracks.map((t) => t.title)).toEqual(['1', '2', '3', '4', '5']);
    });

    it('answers [] (and logs) when the server cannot serve history yet', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        request.mockRejectedValue(
            Object.assign(new Error('Not Found'), {
                response: { status: 404 },
            }),
        );
        await expect(getRecentTracks()).resolves.toEqual([]);
        expect(warn).toHaveBeenCalled();
    });

    it('answers [] for a response of the wrong shape', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        request.mockResolvedValue({ data: '<html></html>' });
        await expect(getRecentTracks()).resolves.toEqual([]);
    });
});
