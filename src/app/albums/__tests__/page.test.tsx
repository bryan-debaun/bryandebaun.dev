import { render, screen } from '@testing-library/react';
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
