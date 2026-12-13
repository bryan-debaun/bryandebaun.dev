import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpstreamError } from '@/lib/upstream-error';

const getNowPlaying = vi.fn();
const getRecentTracks = vi.fn();
vi.mock('@/lib/services/now-playing', () => ({
    getNowPlaying: () => getNowPlaying(),
    getRecentTracks: () => getRecentTracks(),
}));

import { GET } from '../route';

afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

describe('GET /api/now-playing', () => {
    it('answers the track with a short shared cache', async () => {
        const track = { title: 'T', artists: ['A'], album: null };
        getNowPlaying.mockResolvedValue(track);
        const res = await GET();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ nowPlaying: track, recent: [] });
        expect(res.headers.get('cache-control')).toContain('s-maxage=15');
        // History is only asked for when nothing plays.
        expect(getRecentTracks).not.toHaveBeenCalled();
    });

    it('answers the recent listens when nothing is playing', async () => {
        const recent = [
            {
                title: 'T',
                artists: ['A'],
                album: null,
                playedAt: '2026-12-13T11:00:00Z',
            },
        ];
        getNowPlaying.mockResolvedValue(null);
        getRecentTracks.mockResolvedValue(recent);
        expect(await (await GET()).json()).toEqual({
            nowPlaying: null,
            recent,
        });
    });

    it('passes an upstream failure through, uncached', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        getNowPlaying.mockRejectedValue(
            new UpstreamError('nowPlaying', { status: 503 }),
        );
        const res = await GET();
        expect(res.status).toBe(503);
        expect(res.headers.get('cache-control')).toBeNull();
    });
});
