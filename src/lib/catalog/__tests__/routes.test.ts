import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth-guard', () => ({ requireAdmin: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn().mockResolvedValue({
        auth: {
            getSession: vi.fn().mockResolvedValue({
                data: { session: { access_token: 'jwt' } },
            }),
        },
    }),
}));
const api = {
    createBook: vi.fn(),
    updateBook: vi.fn(),
    deleteBook: vi.fn(),
    updateMovie: vi.fn(),
    createSeries: vi.fn(),
    deleteSeries: vi.fn(),
    addSeriesReview: vi.fn(),
    createAlbum: vi.fn(),
    updateAlbum: vi.fn(),
    deleteAlbum: vi.fn(),
    createArtist: vi.fn(),
    updateArtist: vi.fn(),
    addArtistReview: vi.fn(),
};
const createApi = vi.fn((_token?: string) => ({ api }));
vi.mock('@/lib/mcp', () => ({
    createApi: (token?: string) => createApi(token),
}));

import { requireAdmin } from '@/lib/auth-guard';
import {
    addArtistReview,
    addSeriesReview,
    albumRoutes,
    artistRoutes,
    bookRoutes,
    movieRoutes,
    seriesRoutes,
    publicItemRoute,
    publicListRoute,
} from '../routes';

const req = (body?: string) =>
    new Request('http://localhost/x', {
        method: 'POST',
        body,
    }) as unknown as NextRequest;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
    vi.mocked(requireAdmin).mockResolvedValue(null);
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
});

describe('adminRoutes', () => {
    it('returns the guard response before reading the body', async () => {
        const denied = new Response(null, { status: 401 });
        vi.mocked(requireAdmin).mockResolvedValueOnce(denied as never);
        const res = await bookRoutes.POST(req('not json'));
        expect(res).toBe(denied);
        expect(api.createBook).not.toHaveBeenCalled();
    });

    it('creates with the admin token and passes the rating through', async () => {
        api.createBook.mockResolvedValue({ data: { id: 7, rating: 8 } });
        const res = await bookRoutes.POST(
            req(JSON.stringify({ title: 'T', rating: 8 })),
        );
        expect(res.status).toBe(201);
        expect(createApi).toHaveBeenCalledWith('jwt');
        expect(api.createBook).toHaveBeenCalledWith({ title: 'T', rating: 8 });
        expect(await res.json()).toEqual({ id: 7, rating: 8 });
    });

    it('answers 400 for a body that is not a JSON object', async () => {
        for (const body of ['not json', '[1]', 'null']) {
            const res = await bookRoutes.POST(req(body));
            expect(res.status).toBe(400);
        }
        expect(api.createBook).not.toHaveBeenCalled();
    });

    it('answers 400 for an id that is not a positive integer', async () => {
        for (const id of ['abc', '0', '-1', '1.5']) {
            const res = await bookRoutes.DELETE(req(), ctx(id));
            expect(res.status).toBe(400);
        }
        expect(api.deleteBook).not.toHaveBeenCalled();
    });

    it('sends a rating of null through on update, so it can be cleared', async () => {
        api.updateBook.mockResolvedValue({ data: { id: 3, rating: null } });
        const res = await bookRoutes.PATCH(
            req(JSON.stringify({ rating: null })),
            ctx('3'),
        );
        expect(res.status).toBe(200);
        expect(api.updateBook).toHaveBeenCalledWith(3, { rating: null });
    });

    it("passes the upstream's 4xx status through", async () => {
        api.updateBook.mockRejectedValue({
            isAxiosError: true,
            response: { status: 404 },
        });
        const res = await bookRoutes.PATCH(
            req(JSON.stringify({ title: 'x' })),
            ctx('3'),
        );
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'Failed to update book' });
    });

    it('deletes and answers 204', async () => {
        api.deleteBook.mockResolvedValue({});
        const res = await bookRoutes.DELETE(req(), ctx('5'));
        expect(res.status).toBe(204);
        expect(api.deleteBook).toHaveBeenCalledWith(5);
    });
});

describe('kinds whose update body once carried the id', () => {
    // Deprecated in client 2.0 (mcp-server#233): the URL decides.
    it('take the id from the URL and send none in the body', async () => {
        api.updateMovie.mockResolvedValue({ data: { id: 4 } });
        await movieRoutes.PATCH(
            req(JSON.stringify({ id: 99, title: 'T' })),
            ctx('4'),
        );
        expect(api.updateMovie).toHaveBeenCalledWith(4, { title: 'T' });
    });
});

describe('series routes', () => {
    it('create a series of a kind', async () => {
        api.createSeries.mockResolvedValue({ data: { id: 3, kind: 'book' } });
        const res = await seriesRoutes.POST(
            req(JSON.stringify({ kind: 'book', title: 'Mistborn' })),
        );
        expect(res.status).toBe(201);
        expect(api.createSeries).toHaveBeenCalledWith({
            kind: 'book',
            title: 'Mistborn',
        });
    });

    it('say what failed when a delete is refused', async () => {
        api.deleteSeries.mockRejectedValue({
            isAxiosError: true,
            response: { status: 400 },
        });
        const res = await seriesRoutes.DELETE(req(), ctx('3'));
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ error: 'Failed to delete series' });
    });
});

describe('addSeriesReview', () => {
    it('is guarded before anything else', async () => {
        const denied = new Response(null, { status: 403 });
        vi.mocked(requireAdmin).mockResolvedValueOnce(denied as never);
        const res = await addSeriesReview(req('not json'), ctx('3'));
        expect(res).toBe(denied);
        expect(api.addSeriesReview).not.toHaveBeenCalled();
    });

    it('adds a review to the series in the URL', async () => {
        api.addSeriesReview.mockResolvedValue({ data: { id: 9, rating: 8 } });
        const res = await addSeriesReview(
            req(JSON.stringify({ rating: 8, body: 'Great' })),
            ctx('3'),
        );
        expect(res.status).toBe(201);
        expect(api.addSeriesReview).toHaveBeenCalledWith(3, {
            rating: 8,
            body: 'Great',
        });
        expect(await res.json()).toEqual({ id: 9, rating: 8 });
    });

    it('answers 400 for a bad id or body', async () => {
        expect((await addSeriesReview(req('{}'), ctx('x'))).status).toBe(400);
        expect((await addSeriesReview(req('[]'), ctx('3'))).status).toBe(400);
        expect(api.addSeriesReview).not.toHaveBeenCalled();
    });

    it('maps an upstream failure', async () => {
        api.addSeriesReview.mockRejectedValue({
            isAxiosError: true,
            response: { status: 404 },
        });
        const res = await addSeriesReview(req('{}'), ctx('3'));
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'Failed to review series' });
    });
});

describe('public read routes', () => {
    it('list: answers the list as sent', async () => {
        const res = await publicListRoute(async () => ({ total: 0 }))();
        expect(await res.json()).toEqual({ total: 0 });
    });

    it('item: 404 when missing, 400 for a bad id', async () => {
        const get = vi.fn().mockResolvedValue(null);
        const route = publicItemRoute(get);
        expect((await route(req(), ctx('2'))).status).toBe(404);
        expect((await route(req(), ctx('x'))).status).toBe(400);
        expect(get).toHaveBeenCalledTimes(1);
    });
});

describe('music routes (#205)', () => {
    it('creates an album with its artists as sent', async () => {
        api.createAlbum.mockResolvedValue({ data: { id: 2, title: 'Kid A' } });
        const body = { title: 'Kid A', albumType: 'ALBUM', artistIds: [4] };
        const res = await albumRoutes.POST(req(JSON.stringify(body)));
        expect(res.status).toBe(201);
        expect(api.createAlbum).toHaveBeenCalledWith(body);
    });

    it('updates an album by the id in the URL', async () => {
        api.updateAlbum.mockResolvedValue({ data: { id: 2 } });
        const res = await albumRoutes.PATCH(
            req(JSON.stringify({ artistIds: [] })),
            ctx('2'),
        );
        expect(res.status).toBe(200);
        expect(api.updateAlbum).toHaveBeenCalledWith(2, { artistIds: [] });
    });

    it('deletes an album', async () => {
        api.deleteAlbum.mockResolvedValue({ data: {} });
        const res = await albumRoutes.DELETE(req(), ctx('2'));
        expect(res.status).toBe(204);
        expect(api.deleteAlbum).toHaveBeenCalledWith(2);
    });

    it('creates and updates an artist', async () => {
        api.createArtist.mockResolvedValue({ data: { id: 4, name: 'R' } });
        expect(
            (await artistRoutes.POST(req(JSON.stringify({ name: 'R' }))))
                .status,
        ).toBe(201);
        api.updateArtist.mockResolvedValue({ data: { id: 4 } });
        await artistRoutes.PATCH(req(JSON.stringify({ bio: 'B' })), ctx('4'));
        expect(api.updateArtist).toHaveBeenCalledWith(4, { bio: 'B' });
    });

    it('rates an artist through a review', async () => {
        api.addArtistReview.mockResolvedValue({ data: { id: 9, rating: 9 } });
        const res = await addArtistReview(
            req(JSON.stringify({ rating: 9 })),
            ctx('4'),
        );
        expect(res.status).toBe(201);
        expect(api.addArtistReview).toHaveBeenCalledWith(4, { rating: 9 });
    });

    it('guards the artist review before anything else', async () => {
        const denied = new Response(null, { status: 403 });
        vi.mocked(requireAdmin).mockResolvedValueOnce(denied as never);
        expect(await addArtistReview(req('{}'), ctx('4'))).toBe(denied);
        expect(api.addArtistReview).not.toHaveBeenCalled();
    });

    it('names the artist when its review fails', async () => {
        api.addArtistReview.mockRejectedValue(new Error('down'));
        const res = await addArtistReview(req('{}'), ctx('4'));
        expect(res.status).toBeGreaterThanOrEqual(500);
        expect((await res.json()).error).toMatch(/review artist/);
    });
});
