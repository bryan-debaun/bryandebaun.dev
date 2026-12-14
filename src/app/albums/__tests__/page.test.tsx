import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const catalog = vi.hoisted(() => ({ getAlbum: vi.fn() }));
vi.mock('@/lib/catalog/server', () => catalog);
const notFound = vi.hoisted(() =>
    vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
);
vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push: vi.fn() }),
    notFound,
}));

import AlbumPage from '../[id]/page';

const album = {
    id: 2,
    title: 'Kid A',
    albumType: 'EP',
    status: 'COMPLETED',
    spotifyId: '6GjwtEZcfenmOf6l18N7T7',
    coverUrl: 'https://coverartarchive.org/x.jpg',
    releasedAt: '2000-10-02T00:00:00.000Z',
    rating: 10,
    review: 'Cold and perfect.',
    ratedAt: '2026-01-01T00:00:00.000Z',
    artists: [{ id: 4, name: 'Radiohead' }],
    createdAt: '',
    updatedAt: '2026-01-01T00:00:00.000Z',
};
const page = (id: string) => AlbumPage({ params: Promise.resolve({ id }) });

afterEach(() => vi.resetAllMocks());

describe('Album page (#205)', () => {
    it('shows the cover, artists, type, Spotify link and rating', async () => {
        catalog.getAlbum.mockResolvedValue(album);
        render(await page('2'));
        expect(screen.getByRole('heading', { name: 'Kid A' })).toBeTruthy();
        expect(
            screen
                .getByRole('img', { name: 'Cover of Kid A' })
                .getAttribute('src'),
        ).toBe(album.coverUrl);
        expect(
            screen
                .getByRole('link', { name: 'Radiohead' })
                .getAttribute('href'),
        ).toBe('/artists/4');
        expect(screen.getByText('EP')).toBeTruthy();
        expect(
            screen
                .getByRole('link', { name: 'Listen on Spotify' })
                .getAttribute('href'),
        ).toBe('https://open.spotify.com/album/6GjwtEZcfenmOf6l18N7T7');
        expect(screen.getByText('Cold and perfect.')).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Music' }).getAttribute('href'),
        ).toBe('/media?tab=music');
    });

    it('lists the tracks with their lengths, and links to MusicBrainz (mcp-server#284)', async () => {
        catalog.getAlbum.mockResolvedValue({
            ...album,
            musicbrainzId: 'b1392450-e666-3926-a536-22c65f834433',
            tracks: [
                {
                    disc: 1,
                    position: 1,
                    number: '1',
                    title: 'Everything in Its Right Place',
                    lengthMs: 251_000,
                    isrc: null,
                },
                {
                    disc: 1,
                    position: 2,
                    number: '2',
                    title: 'Kid A',
                    lengthMs: 284_000,
                    isrc: null,
                },
            ],
        });
        render(await page('2'));
        const list = screen.getByRole('list', { name: 'Tracks' });
        const rows = within(list).getAllByRole('listitem');
        expect(rows.map((r) => r.textContent)).toEqual([
            '1Everything in Its Right Place4:11',
            '2Kid A4:44',
        ]);
        expect(screen.getByText('2 tracks, 8:55')).toBeTruthy();
        expect(
            screen
                .getByRole('link', { name: 'View on MusicBrainz' })
                .getAttribute('href'),
        ).toBe(
            'https://musicbrainz.org/release-group/b1392450-e666-3926-a536-22c65f834433',
        );
    });

    it('splits a multi-disc album by disc, and leaves out an unknown runtime', async () => {
        catalog.getAlbum.mockResolvedValue({
            ...album,
            tracks: [
                {
                    disc: 1,
                    position: 1,
                    number: 'A1',
                    title: 'One',
                    lengthMs: 60_000,
                    isrc: null,
                },
                {
                    disc: 2,
                    position: 1,
                    number: 'B1',
                    title: 'Two',
                    lengthMs: null,
                    isrc: null,
                },
            ],
        });
        render(await page('2'));
        expect(
            within(screen.getByRole('list', { name: 'Disc 1' })).getByText(
                'One',
            ),
        ).toBeTruthy();
        expect(
            within(screen.getByRole('list', { name: 'Disc 2' })).getByText(
                'Two',
            ),
        ).toBeTruthy();
        expect(screen.getByText('2 tracks')).toBeTruthy();
    });

    it('shows no Tracks section before the tracks are fetched', async () => {
        catalog.getAlbum.mockResolvedValue({ ...album, tracks: [] });
        render(await page('2'));
        expect(screen.queryByRole('heading', { name: 'Tracks' })).toBeNull();
        expect(
            screen.queryByRole('link', { name: 'View on MusicBrainz' }),
        ).toBeNull();
    });

    it('draws no cover that is not a web image', async () => {
        catalog.getAlbum.mockResolvedValue({
            ...album,
            coverUrl: 'javascript:alert(1)',
            spotifyId: undefined,
        });
        render(await page('2'));
        expect(screen.queryByRole('img')).toBeNull();
        expect(
            screen.queryByRole('link', { name: 'Listen on Spotify' }),
        ).toBeNull();
    });

    it('is a 404 for a missing album or a bad id, without asking for a bad id', async () => {
        catalog.getAlbum.mockResolvedValue(null);
        await expect(page('9')).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(page('abc')).rejects.toThrow('NEXT_NOT_FOUND');
        expect(catalog.getAlbum).toHaveBeenCalledTimes(1);
    });
});
