import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const catalog = vi.hoisted(() => ({ getArtist: vi.fn(), listAlbums: vi.fn() }));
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

import ArtistPage from '../[id]/page';

const artist = {
    id: 4,
    name: 'Radiohead',
    bio: 'From Abingdon.',
    website: 'https://radiohead.com',
    rating: 9,
    review: null,
    ratedAt: null,
    albums: [],
    createdAt: '',
    updatedAt: '',
};
const page = (id: string) => ArtistPage({ params: Promise.resolve({ id }) });

afterEach(() => vi.resetAllMocks());

describe('Artist page (#205)', () => {
    it('shows the bio, website, rating and albums in release order', async () => {
        catalog.getArtist.mockResolvedValue(artist);
        catalog.listAlbums.mockResolvedValue({
            albums: [
                {
                    id: 2,
                    title: 'Kid A',
                    albumType: 'ALBUM',
                    releasedAt: '2000-10-02',
                },
                {
                    id: 1,
                    title: 'Pablo Honey',
                    albumType: 'ALBUM',
                    releasedAt: '1993-02-22',
                },
                {
                    id: 3,
                    title: 'Drill',
                    albumType: 'EP',
                    releasedAt: '1992-05-05',
                },
            ],
            total: 3,
        });
        render(await page('4'));

        expect(catalog.listAlbums).toHaveBeenCalledWith({ artistId: 4 });
        expect(screen.getByText('From Abingdon.')).toBeTruthy();
        expect(
            screen
                .getByRole('link', { name: 'radiohead.com' })
                .getAttribute('href'),
        ).toBe('https://radiohead.com');
        expect(screen.getByText('9 / 10')).toBeTruthy();
        const list = screen.getByRole('list', { name: 'Albums' });
        expect(
            within(list)
                .getAllByRole('listitem')
                .map((li) => li.textContent),
        ).toEqual(['Drill (1992, EP)', 'Pablo Honey (1993)', 'Kid A (2000)']);
        expect(
            within(list)
                .getByRole('link', { name: 'Kid A' })
                .getAttribute('href'),
        ).toBe('/albums/2');
    });

    it('says so when no albums are listed, and links no unsafe website', async () => {
        catalog.getArtist.mockResolvedValue({
            ...artist,
            website: 'javascript:alert(1)',
        });
        catalog.listAlbums.mockResolvedValue({ albums: [], total: 0 });
        render(await page('4'));
        expect(screen.getByText('No albums listed')).toBeTruthy();
        expect(screen.queryByRole('link', { name: /alert/ })).toBeNull();
    });

    it('is a 404 for a missing artist', async () => {
        catalog.getArtist.mockResolvedValue(null);
        await expect(page('9')).rejects.toThrow('NEXT_NOT_FOUND');
        expect(catalog.listAlbums).not.toHaveBeenCalled();
    });
});
