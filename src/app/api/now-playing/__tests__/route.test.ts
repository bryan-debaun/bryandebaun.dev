import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpstreamError } from '@/lib/upstream-error';

const getNowPlaying = vi.fn();
vi.mock('@/lib/services/now-playing', () => ({
    getNowPlaying: () => getNowPlaying(),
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
        expect(await res.json()).toEqual({ nowPlaying: track });
        expect(res.headers.get('cache-control')).toContain('s-maxage=15');
    });

    it('answers null when nothing is playing', async () => {
        getNowPlaying.mockResolvedValue(null);
        expect(await (await GET()).json()).toEqual({ nowPlaying: null });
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
