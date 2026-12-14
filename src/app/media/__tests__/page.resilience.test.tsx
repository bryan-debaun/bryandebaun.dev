import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', async (original) => ({
    ...(await original<typeof import('next/navigation')>()),
    useRouter: () => ({ refresh: vi.fn() }),
}));

const catalog = vi.hoisted(() => ({
    listBooks: vi.fn(),
    listMovies: vi.fn(),
    listVideoGames: vi.fn(),
    listAlbums: vi.fn(),
    listContentCreators: vi.fn(),
    listSeries: vi.fn(),
}));
vi.mock('@/lib/catalog/server', () => catalog);

const bets = vi.hoisted(() => ({
    listPublicBets: vi.fn(),
    getPublicBetAnalytics: vi.fn(),
}));
vi.mock('@/lib/services/public-bets', () => bets);

import Page from '../page';

const down = () => Promise.reject(new Error('socket hang up'));

beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    catalog.listBooks.mockResolvedValue({ books: [] });
    catalog.listMovies.mockResolvedValue({ movies: [] });
    catalog.listVideoGames.mockResolvedValue({ videoGames: [] });
    catalog.listAlbums.mockResolvedValue({ albums: [] });
    catalog.listContentCreators.mockResolvedValue({ creators: [] });
    catalog.listSeries.mockResolvedValue({ series: [] });
    bets.listPublicBets.mockResolvedValue([]);
    bets.getPublicBetAnalytics.mockResolvedValue(null);
});

afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

describe('Media page when a source fails', () => {
    it('shows the failure in that tab only, and the rest of the page', async () => {
        catalog.listBooks.mockImplementation(down);
        render(await Page());

        expect(screen.getByRole('heading', { name: 'Media' })).toBeTruthy();
        expect(
            screen.getByText(/The books couldn.t be loaded just now/),
        ).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
        expect(screen.getAllByRole('alert')).toHaveLength(1);
    });

    it('keeps the other tabs when only the music fails (#205)', async () => {
        catalog.listAlbums.mockImplementation(down);
        render(await Page({ searchParams: Promise.resolve({ tab: 'music' }) }));
        expect(
            screen.getByText(/The music couldn.t be loaded just now/),
        ).toBeTruthy();
        expect(screen.getAllByRole('alert')).toHaveLength(1);
        expect(screen.getByRole('tab', { name: 'Books' })).toBeTruthy();
    });

    it('still shows the bets when only the scoreboard fails', async () => {
        bets.getPublicBetAnalytics.mockImplementation(down);
        render(await Page());
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('lets the error boundary take over when every source is down', async () => {
        for (const fn of [
            catalog.listBooks,
            catalog.listMovies,
            catalog.listVideoGames,
            catalog.listAlbums,
            catalog.listContentCreators,
            bets.listPublicBets,
        ]) {
            fn.mockImplementation(down);
        }
        await expect(Page()).rejects.toThrow('socket hang up');
    });
});
