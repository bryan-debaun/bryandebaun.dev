import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const api = { nowPlaying: vi.fn(), liked: vi.fn() };
const request = vi.fn();
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api, request }) }));

import {
    getLikedTracks,
    getNowPlaying,
    getRecentTracks,
    spotifyAlbumId,
    spotifyTrackUrl,
    STALE_AFTER_MS,
} from '../now-playing';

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
            albumId: '1DFixLWuPkv3KT3TnV35m3',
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
            url: 'https://open.spotify.com/track/t1',
            albumId: '1DFixLWuPkv3KT3TnV35m3',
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
            // A server before mcp-server#262 sends no id: no link, still shown.
            data: {
                items: [
                    {
                        ...item('One'),
                        id: 'abc123',
                        albumId: '1DFixLWuPkv3KT3TnV35m3',
                    },
                    item('Two'),
                ],
            },
        });
        await expect(getRecentTracks()).resolves.toEqual([
            {
                title: 'One',
                artists: ['A'],
                album: 'B',
                url: 'https://open.spotify.com/track/abc123',
                albumId: '1DFixLWuPkv3KT3TnV35m3',
                playedAt: '2026-12-13T11:00:00Z',
            },
            {
                title: 'Two',
                artists: ['A'],
                album: 'B',
                url: null,
                albumId: null,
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

describe('getLikedTracks', () => {
    const saved = (name: string, addedAt = '2026-12-10T09:00:00Z') => ({
        added_at: addedAt,
        track: {
            id: name,
            name,
            artists: [{ name: 'A' }, { name: 'B' }],
            album: { id: '1DFixLWuPkv3KT3TnV35m3', name: 'LP' },
            duration_ms: 1,
            popularity: 50,
        },
    });

    it('asks for five and keeps only title, artists, album and when it was liked', async () => {
        api.liked.mockResolvedValue({
            data: { items: [saved('One')], total: 1, limit: 5, offset: 0 },
        });
        await expect(getLikedTracks()).resolves.toEqual([
            {
                title: 'One',
                artists: ['A', 'B'],
                album: 'LP',
                url: 'https://open.spotify.com/track/One',
                albumId: '1DFixLWuPkv3KT3TnV35m3',
                likedAt: '2026-12-10T09:00:00Z',
            },
        ]);
        expect(api.liked).toHaveBeenCalledWith({ limit: 5 });
    });

    it('drops malformed items and caps the list at the limit', async () => {
        api.liked.mockResolvedValue({
            data: {
                items: [
                    saved('Bad date', 'last week'),
                    { added_at: '2026-12-10T09:00:00Z', track: null },
                    {
                        ...saved('No album'),
                        track: { name: 'No album', artists: [] },
                    },
                    ...['1', '2', '3', '4', '5'].map((n) => saved(n)),
                ],
            },
        });
        const tracks = await getLikedTracks();
        expect(tracks.map((t) => t.title)).toEqual([
            'No album',
            '1',
            '2',
            '3',
            '4',
        ]);
        expect(tracks[0].album).toBeNull();
    });

    it('answers [] (and logs) when the read fails', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        api.liked.mockRejectedValue(
            Object.assign(new Error('Bad Gateway'), {
                response: { status: 502 },
            }),
        );
        await expect(getLikedTracks()).resolves.toEqual([]);
        expect(warn).toHaveBeenCalled();
    });
});

describe('spotifyTrackUrl', () => {
    it('links a Spotify id', () => {
        expect(spotifyTrackUrl('67Hna13dNDkZvBpTXRIaOJ')).toBe(
            'https://open.spotify.com/track/67Hna13dNDkZvBpTXRIaOJ',
        );
    });

    it.each([
        null,
        undefined,
        '',
        '../../evil',
        'abc?x=1',
        'javascript:alert(1)',
        42,
    ])('refuses %j', (id) => {
        expect(spotifyTrackUrl(id)).toBeNull();
    });
});

describe('spotifyAlbumId (#219)', () => {
    it('keeps an id exactly as Spotify sends it', () => {
        expect(spotifyAlbumId('1DFixLWuPkv3KT3TnV35m3')).toBe(
            '1DFixLWuPkv3KT3TnV35m3',
        );
    });

    it.each([
        null,
        undefined,
        '',
        'short',
        'spotify:album:1DFixLWuPkv3KT3TnV35m3',
        42,
    ])('drops %j', (id) => {
        expect(spotifyAlbumId(id)).toBeNull();
    });
});
