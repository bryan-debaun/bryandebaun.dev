import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Album, AlbumDraft, Artist } from '@bryandebaun/mcp-client';

vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push: vi.fn() }),
}));

import { AlbumsTable } from '../albums';
import { ArtistsTable } from '../artists';

const stamp = { createdAt: '', updatedAt: '' };
const radiohead: Artist = {
    id: 4,
    name: 'Radiohead',
    rating: 9,
    review: null,
    ratedAt: null,
    albums: [{ id: 2, title: 'Kid A' }],
    ...stamp,
};
const kidA: Album = {
    id: 2,
    title: 'Kid A',
    albumType: 'ALBUM' as Album['albumType'],
    releasedAt: '2000-10-02T00:00:00.000Z',
    status: 'COMPLETED' as Album['status'],
    rating: 10,
    review: null,
    ratedAt: null,
    artists: [{ id: 4, name: 'Radiohead' }],
    ...stamp,
};
const draft: AlbumDraft = {
    title: 'In Rainbows',
    albumType: 'ALBUM',
    releasedAt: '2007-10-10',
    musicbrainzId: 'mb-1',
    upc: null,
    spotifyId: null,
    artists: ['Radiohead'],
    coverUrl: 'https://coverartarchive.org/release-group/mb-1/front-250',
    source: { name: 'MusicBrainz', id: 'mb-1', url: 'https://musicbrainz.org' },
};

const SPOTIFY_ID = '5vkqYmiPBYLaalcmjujWxK';
const SPOTIFY_LINK = `https://open.spotify.com/album/${SPOTIFY_ID}`;
const SPOTIFY_LINK_QUERY = encodeURIComponent(SPOTIFY_LINK);

let sent: { url: string; method: string; body?: unknown }[];
const writes = () => sent.filter((c) => c.method !== 'GET');

function wrap(ui: ReactNode) {
    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
    sent = [];
    let next = 100;
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit = {}) => {
            const method = init.method ?? 'GET';
            const body = init.body ? JSON.parse(String(init.body)) : undefined;
            sent.push({ url, method, body });
            if (url === '/api/mcp/artists')
                return new Response(JSON.stringify({ artists: [radiohead] }));
            if (url.startsWith('/api/admin/albums/suggest'))
                return new Response(
                    JSON.stringify({
                        suggestions: [
                            {
                                lookupId: 'mb-1',
                                title: 'In Rainbows',
                                year: 2007,
                                credit: 'Radiohead',
                                imageUrl: null,
                                source: draft.source,
                            },
                        ],
                    }),
                );
            if (url === '/api/admin/albums/lookup?id=mb-1')
                return new Response(JSON.stringify(draft));
            if (url === `/api/admin/albums/lookup?id=${SPOTIFY_LINK_QUERY}`)
                return new Response(
                    JSON.stringify({
                        ...draft,
                        upc: '634904032425',
                        spotifyId: SPOTIFY_ID,
                    }),
                );
            if (method === 'GET') return new Response('{"x":[]}');
            if (url.endsWith('/reviews'))
                return new Response(JSON.stringify({ id: 9, ...body }), {
                    status: 201,
                });
            // Like the server: the stored entry with the changes applied.
            const id = url.match(/\/(\d+)$/)?.[1];
            const stored: Record<string, object> = {
                '/api/admin/artists/4': radiohead,
                '/api/admin/albums/2': kidA,
            };
            return new Response(
                JSON.stringify({
                    ...(stored[url] ?? { rating: null }),
                    id: id ? Number(id) : next++,
                    ...body,
                }),
                { status: method === 'POST' ? 201 : 200 },
            );
        }),
    );
});

afterEach(() => vi.unstubAllGlobals());

describe('AlbumsTable (#205)', () => {
    it('lists albums with their artist, year, rating and status', () => {
        wrap(<AlbumsTable albums={[kidA]} />);
        expect(
            screen.getByRole('link', { name: 'Kid A' }).getAttribute('href'),
        ).toBe('/albums/2');
        expect(
            screen
                .getByRole('link', { name: 'Radiohead' })
                .getAttribute('href'),
        ).toBe('/artists/4');
        expect(screen.getAllByText('2000').length).toBeGreaterThan(0);
    });

    it('creates an album, crediting existing artists and creating new ones', async () => {
        wrap(<AlbumsTable albums={[]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: '+ New Album' }));
        fireEvent.change(screen.getByRole('combobox', { name: /Title/ }), {
            target: { value: 'Amok' },
        });
        const types = screen.getByRole('radiogroup', { name: 'Album type' });
        fireEvent.click(within(types).getByRole('radio', { name: 'EP' }));
        const artistInput = screen.getByLabelText('Artists');
        fireEvent.change(artistInput, { target: { value: 'radiohead' } });
        fireEvent.keyDown(artistInput, { key: 'Enter' });
        fireEvent.change(artistInput, {
            target: { value: 'Atoms for Peace' },
        });
        fireEvent.change(screen.getByLabelText('Spotify link or ID'), {
            target: { value: 'https://open.spotify.com/album/abc' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes()).toEqual([
            {
                url: '/api/admin/artists',
                method: 'POST',
                body: { name: 'Atoms for Peace' },
            },
            {
                url: '/api/admin/albums',
                method: 'POST',
                body: {
                    title: 'Amok',
                    status: 'NOT_STARTED',
                    albumType: 'EP',
                    spotifyId: 'https://open.spotify.com/album/abc',
                    artistIds: [4, 100],
                },
            },
        ]);
    });

    it('fills a new album from a MusicBrainz suggestion', async () => {
        wrap(<AlbumsTable albums={[]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: '+ New Album' }));
        fireEvent.change(screen.getByRole('combobox', { name: /Title/ }), {
            target: { value: 'in rain' },
        });
        fireEvent.click(
            await screen.findByRole('option', {
                name: 'In Rainbows (2007), Radiohead',
            }),
        );
        await screen.findByText(
            'Filled the empty fields from MusicBrainz. Check them before saving.',
        );
        expect(
            (screen.getByLabelText('Released') as HTMLInputElement).value,
        ).toBe('2007-10-10');
        expect(
            (screen.getByLabelText('Cover image URL') as HTMLInputElement)
                .value,
        ).toBe(draft.coverUrl);
        expect(
            screen.getByRole('button', { name: 'Remove Radiohead' }),
        ).toBeTruthy();
        const types = screen.getByRole('radiogroup', { name: 'Album type' });
        expect(
            within(types)
                .getByRole('radio', { name: 'Album' })
                .getAttribute('aria-checked'),
        ).toBe('true');
        // Saved with its release group, so the server fetches the tracks.
        expect(
            (
                screen.getByLabelText(
                    'MusicBrainz release group ID',
                ) as HTMLInputElement
            ).value,
        ).toBe('mb-1');
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes().at(-1)?.body).toMatchObject({
            title: 'In Rainbows',
            musicbrainzId: 'mb-1',
        });
    });

    it('looks a new album up by its Spotify link (mcp-server#284)', async () => {
        wrap(<AlbumsTable albums={[]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: '+ New Album' }));
        const spotify = screen.getByLabelText('Spotify link or ID');
        fireEvent.change(spotify, { target: { value: 'not a link' } });
        fireEvent.click(screen.getByRole('button', { name: 'Look up' }));
        expect(
            await screen.findByText("That isn't a Spotify album link or ID."),
        ).toBeTruthy();

        fireEvent.change(spotify, { target: { value: SPOTIFY_LINK } });
        fireEvent.click(screen.getByRole('button', { name: 'Look up' }));
        await waitFor(() =>
            expect(
                (
                    screen.getByLabelText(
                        'Barcode (UPC or EAN)',
                    ) as HTMLInputElement
                ).value,
            ).toBe('634904032425'),
        );
        expect(
            (
                screen.getByLabelText(/Title/, {
                    selector: 'input',
                }) as HTMLInputElement
            ).value,
        ).toBe('In Rainbows');
        // What was typed stays: the link, not the bare id.
        expect((spotify as HTMLInputElement).value).toBe(SPOTIFY_LINK);
    });

    it('sends the artists on every edit, so removing them all clears them', async () => {
        wrap(<AlbumsTable albums={[kidA]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: 'Edit Kid A' }));
        fireEvent.click(
            screen.getByRole('button', { name: 'Remove Radiohead' }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        const patch = writes().find((c) => c.method === 'PATCH');
        expect(patch?.url).toBe('/api/admin/albums/2');
        expect(patch?.body).toMatchObject({ artistIds: [], rating: 10 });
    });
});

describe('ArtistsTable (#205)', () => {
    it('rates a new artist through a review after creating it', async () => {
        wrap(<ArtistsTable artists={[]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: '+ New Artist' }));
        fireEvent.change(screen.getByLabelText(/Name/, { selector: 'input' }), {
            target: { value: 'Portishead' },
        });
        fireEvent.click(
            screen.getByRole('button', { name: 'Rate 8 out of 10' }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes()).toEqual([
            {
                url: '/api/admin/artists',
                method: 'POST',
                body: { name: 'Portishead' },
            },
            {
                url: '/api/admin/artists/100/reviews',
                method: 'POST',
                body: { rating: 8 },
            },
        ]);
    });

    it('adds no review when the rating did not change', async () => {
        wrap(<ArtistsTable artists={[radiohead]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: 'Edit Radiohead' }));
        fireEvent.change(screen.getByLabelText('Bio'), {
            target: { value: 'From Abingdon.' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes()).toEqual([
            {
                url: '/api/admin/artists/4',
                method: 'PATCH',
                body: { name: 'Radiohead', bio: 'From Abingdon.' },
            },
        ]);
    });

    it('reviews an edited artist whose rating changed', async () => {
        wrap(<ArtistsTable artists={[radiohead]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: 'Edit Radiohead' }));
        fireEvent.click(
            screen.getByRole('button', { name: 'Rate 7 out of 10' }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(writes().map((c) => [c.method, c.url, c.body])).toEqual([
            ['PATCH', '/api/admin/artists/4', { name: 'Radiohead' }],
            ['POST', '/api/admin/artists/4/reviews', { rating: 7 }],
        ]);
    });

    it('shows how many albums each artist has', () => {
        wrap(<ArtistsTable artists={[radiohead]} />);
        expect(
            screen
                .getByRole('link', { name: 'Radiohead' })
                .getAttribute('href'),
        ).toBe('/artists/4');
    });
});
