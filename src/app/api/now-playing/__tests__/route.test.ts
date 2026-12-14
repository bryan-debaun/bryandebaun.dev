import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpstreamError } from '@/lib/upstream-error';

vi.mock('server-only', () => ({}));
const listAlbums = vi.fn();
vi.mock('@/lib/catalog/server', () => ({ listAlbums: () => listAlbums() }));

const getNowPlaying = vi.fn();
const getRecentTracks = vi.fn();
const getLikedTracks = vi.fn();
vi.mock('@/lib/services/now-playing', () => ({
    getNowPlaying: () => getNowPlaying(),
    getRecentTracks: () => getRecentTracks(),
    getLikedTracks: () => getLikedTracks(),
}));

import { GET } from '../route';
import { clearAlbumLinks } from '@/lib/services/album-links';

afterEach(() => {
    clearAlbumLinks();
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

describe('GET /api/now-playing', () => {
    it('answers the track with a short shared cache', async () => {
        const track = { title: 'T', artists: ['A'], album: null };
        getNowPlaying.mockResolvedValue(track);
        const res = await GET();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
            nowPlaying: { ...track, albumHref: null },
            recent: [],
            liked: [],
        });
        expect(res.headers.get('cache-control')).toContain('s-maxage=15');
        // History is only asked for when nothing plays.
        expect(getRecentTracks).not.toHaveBeenCalled();
        expect(getLikedTracks).not.toHaveBeenCalled();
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
            recent: [{ ...recent[0], albumHref: null }],
            liked: [],
        });
        expect(getLikedTracks).not.toHaveBeenCalled();
    });

    it('falls back to the latest liked songs when there is no history', async () => {
        const liked = [
            {
                title: 'T',
                artists: ['A'],
                album: null,
                likedAt: '2026-12-10T09:00:00Z',
            },
        ];
        getNowPlaying.mockResolvedValue(null);
        getRecentTracks.mockResolvedValue([]);
        getLikedTracks.mockResolvedValue(liked);
        expect(await (await GET()).json()).toEqual({
            nowPlaying: null,
            recent: [],
            liked: [{ ...liked[0], albumHref: null }],
        });
    });

    // #219: a track whose album is in the library links to its page.
    const KID_A = '6GjwtEZcfenmOf6l18N7T7';
    const playing = (albumId: string | null) => ({
        title: 'Idioteque',
        artists: ['Radiohead'],
        album: 'Kid A',
        url: null,
        albumId,
    });

    it('links the album when the library has it, and never sends its Spotify id', async () => {
        getNowPlaying.mockResolvedValue(playing(KID_A));
        listAlbums.mockResolvedValue({
            albums: [
                { id: 7, title: 'Kid A', spotifyId: KID_A },
                { id: 8, title: 'Amnesiac' },
            ],
        });
        const body = await (await GET()).json();
        expect(body.nowPlaying.albumHref).toBe('/albums/7');
        expect(body.nowPlaying).not.toHaveProperty('albumId');
    });

    it('leaves an album the library lacks unlinked', async () => {
        getNowPlaying.mockResolvedValue(playing('1DFixLWuPkv3KT3TnV35m3'));
        listAlbums.mockResolvedValue({
            albums: [{ id: 7, title: 'Kid A', spotifyId: KID_A }],
        });
        expect((await (await GET()).json()).nowPlaying.albumHref).toBeNull();
    });

    it('reads the library only for a track with an album id, then keeps it a while', async () => {
        getNowPlaying.mockResolvedValue(playing(null));
        await GET();
        expect(listAlbums).not.toHaveBeenCalled();

        getNowPlaying.mockResolvedValue(playing(KID_A));
        listAlbums.mockResolvedValue({
            albums: [{ id: 7, title: 'Kid A', spotifyId: KID_A }],
        });
        await GET();
        await GET();
        expect(listAlbums).toHaveBeenCalledTimes(1);
    });

    it('shows the track unlinked when the library cannot be read', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        getNowPlaying.mockResolvedValue(playing(KID_A));
        listAlbums.mockRejectedValue(new Error('socket hang up'));
        const res = await GET();
        expect(res.status).toBe(200);
        expect((await res.json()).nowPlaying).toMatchObject({
            title: 'Idioteque',
            albumHref: null,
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
