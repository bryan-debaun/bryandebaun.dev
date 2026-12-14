import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ListeningTile from '../ListeningTile';

const track = {
    title: 'Idioteque',
    artists: ['Radiohead'],
    album: 'Kid A',
    url: 'https://open.spotify.com/track/abc',
};

function show(body: unknown) {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(body))),
    );
    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={qc}>
            <ListeningTile />
        </QueryClientProvider>,
    );
}

afterEach(() => vi.unstubAllGlobals());

describe('ListeningTile (#219)', () => {
    it("links the album to its page when it's in the library", async () => {
        show({
            nowPlaying: { ...track, albumHref: '/albums/7' },
            recent: [],
            liked: [],
        });
        const album = await screen.findByRole('link', { name: 'Kid A' });
        expect(album.getAttribute('href')).toBe('/albums/7');
        expect(album.closest('p')?.textContent).toBe('From Kid A');
        // The track itself still opens in Spotify.
        expect(
            screen
                .getByRole('link', { name: /Idioteque/ })
                .getAttribute('href'),
        ).toBe(track.url);
    });

    it('shows no album line for an album outside the library', async () => {
        show({
            nowPlaying: null,
            recent: [
                {
                    ...track,
                    albumHref: null,
                    playedAt: new Date().toISOString(),
                },
            ],
            liked: [],
        });
        expect(await screen.findByText('Last listened')).toBeTruthy();
        expect(screen.queryByText(/^From/)).toBeNull();
        expect(screen.queryByRole('link', { name: 'Kid A' })).toBeNull();
    });
});
