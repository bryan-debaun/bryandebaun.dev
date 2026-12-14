import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth-guard', () => ({ requireAdmin: vi.fn() }));
vi.mock('@/lib/admin-api', () => ({ adminApi: vi.fn() }));
vi.mock('@/lib/logger', () => ({
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { requireAdmin } from '@/lib/auth-guard';
import { adminApi } from '@/lib/admin-api';
import { logger } from '@/lib/logger';
import {
    albumLookups,
    bookLookups,
    gameLookups,
    movieLookups,
} from '../lookup-routes';

const api = {
    api: {
        suggestBooks: vi.fn(),
        lookupBooks: vi.fn(),
        suggestMovies: vi.fn(),
        lookupMovies: vi.fn(),
        suggestVideoGames: vi.fn(),
        lookupVideoGames: vi.fn(),
        suggestAlbums: vi.fn(),
        lookupAlbums: vi.fn(),
    },
};

const get = (url: string) => new NextRequest(`http://localhost${url}`);
const upstreamError = (status: number, error?: string) =>
    Object.assign(new Error('upstream'), {
        response: { status, data: error ? { error } : {} },
    });

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAdmin).mockResolvedValue(null);
    vi.mocked(adminApi).mockResolvedValue(api as never);
});

describe('lookup routes (#213, #204)', () => {
    it('refuse anyone who is not an admin before calling out', async () => {
        vi.mocked(requireAdmin).mockResolvedValueOnce(
            new Response(null, { status: 403 }) as never,
        );
        const res = await bookLookups.suggest(
            get('/api/admin/books/suggest?q=dune'),
        );
        expect(res.status).toBe(403);
        expect(api.api.suggestBooks).not.toHaveBeenCalled();
    });

    it('suggest passes the query and answers the server’s body', async () => {
        api.api.suggestMovies.mockResolvedValue({
            data: { suggestions: [{ title: 'Heat' }] },
        });
        const res = await movieLookups.suggest(
            get('/api/admin/movies/suggest?q=%20heat%20'),
        );
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ suggestions: [{ title: 'Heat' }] });
        expect(api.api.suggestMovies).toHaveBeenCalledWith({ q: 'heat' });
    });

    it('suggest answers nothing for under 2 characters, without calling out', async () => {
        const res = await gameLookups.suggest(
            get('/api/admin/games/suggest?q=h'),
        );
        expect(await res.json()).toEqual({ suggestions: [] });
        expect(api.api.suggestVideoGames).not.toHaveBeenCalled();
    });

    it('lookup reads the kind’s id parameter', async () => {
        api.api.lookupVideoGames.mockResolvedValue({
            data: { title: 'Hades' },
        });
        const res = await gameLookups.lookup(
            get('/api/admin/games/lookup?igdbId=113112'),
        );
        expect(await res.json()).toEqual({ title: 'Hades' });
        expect(api.api.lookupVideoGames).toHaveBeenCalledWith({
            igdbId: '113112',
        });
    });

    it('lookup without its id is 400', async () => {
        const res = await bookLookups.lookup(get('/api/admin/books/lookup'));
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ error: 'Expected isbn' });
    });

    it.each([
        [404, 'Book not found'],
        [400, 'Invalid ISBN: 123'],
        [503, 'Open Library is unavailable'],
    ])(
        'passes on a %i with the server’s message, as a warning',
        async (status, message) => {
            api.api.lookupBooks.mockRejectedValue(
                upstreamError(status, message),
            );
            const res = await bookLookups.lookup(
                get('/api/admin/books/lookup?isbn=123'),
            );
            expect(res.status).toBe(status);
            expect(await res.json()).toEqual({ error: message });
            expect(logger.warn).toHaveBeenCalled();
            expect(logger.error).not.toHaveBeenCalled();
        },
    );

    it('anything else is a 502 and an error', async () => {
        api.api.suggestBooks.mockRejectedValue(new Error('socket hang up'));
        const res = await bookLookups.suggest(
            get('/api/admin/books/suggest?q=dune'),
        );
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: 'Failed to suggest books' });
        expect(logger.error).toHaveBeenCalled();
    });

    it('albums suggest, and look up by release group, barcode or Spotify album (#205, mcp-server#284)', async () => {
        api.api.suggestAlbums.mockResolvedValue({ data: { suggestions: [] } });
        await albumLookups.suggest(get('/api/admin/albums/suggest?q=kid%20a'));
        expect(api.api.suggestAlbums).toHaveBeenCalledWith({ q: 'kid a' });
        api.api.lookupAlbums.mockResolvedValue({ data: { title: 'Kid A' } });
        const group = 'b1392450-e666-3926-a536-22c65f834433';
        await albumLookups.lookup(get(`/api/admin/albums/lookup?id=${group}`));
        expect(api.api.lookupAlbums).toHaveBeenLastCalledWith({
            musicbrainzId: group,
        });
        await albumLookups.lookup(
            get('/api/admin/albums/lookup?id=634904032425'),
        );
        expect(api.api.lookupAlbums).toHaveBeenLastCalledWith({
            upc: '634904032425',
        });
        await albumLookups.lookup(
            get(
                '/api/admin/albums/lookup?id=spotify%3Aalbum%3A5vkqYmiPBYLaalcmjujWxK',
            ),
        );
        expect(api.api.lookupAlbums).toHaveBeenLastCalledWith({
            spotifyId: 'spotify:album:5vkqYmiPBYLaalcmjujWxK',
        });
        const missing = await albumLookups.lookup(
            get('/api/admin/albums/lookup'),
        );
        expect(await missing.json()).toEqual({ error: 'Expected id' });
    });
});
