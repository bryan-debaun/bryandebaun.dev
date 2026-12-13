import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NowGrid from '../home/NowGrid';
import type { HomeData } from '@/lib/services/home';

const full: HomeData = {
    article: {
        slug: 'cptsd',
        title: 'CPTSD - Thoughts & Reflections',
        summary: 'On healing.',
        publishedAt: '2026-11-01T00:00:00Z',
        tags: ['health'],
    } as HomeData['article'],
    project: {
        name: 'mcp-server',
        description: 'The MCP HTTP API',
        html_url: 'https://github.com/bryan-debaun/mcp-server',
    } as HomeData['project'],
    reading: [{ id: 1, title: 'Dune', author: 'Frank Herbert' }],
    library: { year: 2026, books: 1, movies: 3, games: 0, ratedThisYear: 2 },
};

const empty: HomeData = {
    article: null,
    project: null,
    reading: [],
    library: { year: 2026, books: 0, movies: 0, games: 0, ratedThisYear: 0 },
};

function renderGrid(
    data: HomeData,
    listening: unknown = { nowPlaying: null, recent: [] },
) {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(listening))),
    );
    return render(
        <QueryClientProvider client={new QueryClient()}>
            <NowGrid data={data} />
        </QueryClientProvider>,
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('NowGrid', () => {
    it('shows every tile that has something to say', async () => {
        renderGrid(full, {
            nowPlaying: { title: 'Teardrop', artists: ['Massive Attack'] },
            recent: [],
        });
        expect(
            screen.getByRole('link', { name: /CPTSD - Thoughts/ }),
        ).toHaveProperty('pathname', '/writing/cptsd');
        expect(screen.getByText('mcp-server')).toBeTruthy();
        expect(screen.getByText('Dune')).toBeTruthy();
        expect(screen.getByText('1 book · 3 movies · 0 games')).toBeTruthy();
        expect(screen.getByText('2 rated in 2026')).toBeTruthy();
        expect(await screen.findByText('Teardrop')).toBeTruthy();
        expect(screen.getByText('Listening now')).toBeTruthy();
    });

    it('leaves out empty tiles rather than showing placeholders', async () => {
        renderGrid(empty);
        expect(screen.getByText('Elsewhere')).toBeTruthy();
        for (const label of [
            'Latest writing',
            'Building',
            'Reading',
            'In the library',
            'Listening now',
            'Last listened',
        ]) {
            expect(screen.queryByText(label)).toBeNull();
        }
        // Spotify answered with nothing: the tile still stays out.
        await new Promise((r) => setTimeout(r, 0));
        expect(screen.queryByText('Last listened')).toBeNull();
    });

    it('omits the rated line when nothing was rated this year', () => {
        renderGrid({
            ...full,
            library: { ...full.library, ratedThisYear: 0 },
        });
        expect(screen.queryByText(/rated in/)).toBeNull();
    });

    it('falls back to the last listen, with how long ago, when nothing plays', async () => {
        renderGrid(empty, {
            nowPlaying: null,
            recent: [
                {
                    title: 'Roygbiv',
                    artists: ['Boards of Canada'],
                    album: null,
                    playedAt: new Date(Date.now() - 12 * 60_000).toISOString(),
                },
            ],
        });
        expect(await screen.findByText('Roygbiv')).toBeTruthy();
        expect(screen.getByText('Last listened')).toBeTruthy();
        expect(
            screen.getByText(/Boards of Canada · 12 minutes ago/),
        ).toBeTruthy();
    });

    it('links the track to Spotify in a new tab', async () => {
        renderGrid(empty, {
            nowPlaying: {
                title: 'Teardrop',
                artists: ['Massive Attack'],
                album: 'Mezzanine',
                url: 'https://open.spotify.com/track/67Hna13dNDkZvBpTXRIaOJ',
            },
            recent: [],
        });
        const link = await screen.findByRole('link', {
            name: /Teardrop.*opens in Spotify/,
        });
        expect(link.getAttribute('href')).toBe(
            'https://open.spotify.com/track/67Hna13dNDkZvBpTXRIaOJ',
        );
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toContain('noopener');
    });

    it('falls back to the latest liked song when there is no history', async () => {
        renderGrid(empty, {
            nowPlaying: null,
            recent: [],
            liked: [
                {
                    title: 'Dayvan Cowboy',
                    artists: ['Boards of Canada'],
                    album: null,
                    likedAt: new Date(
                        Date.now() - 3 * 24 * 3_600_000,
                    ).toISOString(),
                },
            ],
        });
        expect(await screen.findByText('Dayvan Cowboy')).toBeTruthy();
        // No url: the title is plain text, not a link.
        expect(
            screen.queryByRole('link', { name: /Dayvan Cowboy/ }),
        ).toBeNull();
        expect(screen.getByText('Latest favorite')).toBeTruthy();
        expect(
            screen.getByText(/Boards of Canada · liked 3 days ago/),
        ).toBeTruthy();
    });
});
