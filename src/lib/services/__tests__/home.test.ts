import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemStatus } from '@bryandebaun/mcp-client';

const {
    listRecentPublishedArticles,
    getShowcaseRepos,
    listBooks,
    listMovies,
    listVideoGames,
} = vi.hoisted(() => ({
    listRecentPublishedArticles: vi.fn(),
    getShowcaseRepos: vi.fn(),
    listBooks: vi.fn(),
    listMovies: vi.fn(),
    listVideoGames: vi.fn(),
}));

vi.mock('@/lib/services/articles', () => ({ listRecentPublishedArticles }));
vi.mock('@/lib/github', () => ({ getShowcaseRepos }));
vi.mock('@/lib/catalog/server', () => ({
    listBooks,
    listMovies,
    listVideoGames,
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }));

import { loadHomeData } from '@/lib/services/home';

const NOW = new Date('2026-12-13T12:00:00Z');

beforeEach(() => {
    vi.clearAllMocks();
    listRecentPublishedArticles.mockResolvedValue([
        { slug: 'cptsd', title: 'CPTSD' },
    ]);
    getShowcaseRepos.mockResolvedValue([
        { name: 'bryandebaun.dev' },
        { name: 'mcp-server' },
    ]);
    listBooks.mockResolvedValue({
        books: [
            {
                id: 1,
                title: 'Dune',
                status: ItemStatus.IN_PROGRESS,
                authors: [{ name: 'Frank Herbert' }],
            },
            {
                id: 2,
                title: 'Read',
                status: ItemStatus.COMPLETED,
                ratedAt: '2026-03-01T00:00:00Z',
            },
        ],
    });
    listMovies.mockResolvedValue({
        movies: [{ id: 3, ratedAt: '2025-12-31T00:00:00Z' }],
    });
    listVideoGames.mockResolvedValue({
        videoGames: [{ id: 4, ratedAt: '2026-07-04T00:00:00Z' }],
    });
});

describe('loadHomeData', () => {
    it('gathers the latest article, the featured repo, reading and the library', async () => {
        const data = await loadHomeData(NOW);
        expect(data.article?.slug).toBe('cptsd');
        expect(data.project?.name).toBe('mcp-server');
        expect(data.reading).toEqual([
            { id: 1, title: 'Dune', author: 'Frank Herbert' },
        ]);
        expect(data.library).toEqual({
            year: 2026,
            books: 2,
            movies: 1,
            games: 1,
            ratedThisYear: 2,
        });
    });

    it('falls back to the first repo when mcp-server is not listed', async () => {
        getShowcaseRepos.mockResolvedValue([{ name: 'pillow' }]);
        expect((await loadHomeData(NOW)).project?.name).toBe('pillow');
    });

    it('turns each failed source into an empty value instead of throwing', async () => {
        listRecentPublishedArticles.mockRejectedValue(new Error('down'));
        getShowcaseRepos.mockRejectedValue(new Error('rate limited'));
        listBooks.mockRejectedValue(new Error('down'));
        const data = await loadHomeData(NOW);
        expect(data.article).toBeNull();
        expect(data.project).toBeNull();
        expect(data.reading).toEqual([]);
        expect(data.library.books).toBe(0);
        expect(data.library.movies).toBe(1);
    });
});
