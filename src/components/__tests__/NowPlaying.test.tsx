import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NowPlaying, { timeAgo } from '../NowPlaying';

function renderWith(response: Response) {
    const fetchMock = vi.fn(async () => response);
    vi.stubGlobal('fetch', fetchMock);
    const view = render(
        <QueryClientProvider client={new QueryClient()}>
            <NowPlaying />
        </QueryClientProvider>,
    );
    return { ...view, fetchMock };
}

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const recent = (newestAgo: number) =>
    [0, 1, 2, 3, 4].map((i) => ({
        title: `Song ${i + 1}`,
        artists: ['Artist'],
        album: null,
        playedAt: ago(newestAgo + i * 5 * MIN),
    }));

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('NowPlaying', () => {
    it('shows the current vibe while a track plays, ignoring history', async () => {
        renderWith(
            json({
                nowPlaying: {
                    title: 'Teardrop',
                    artists: ['Massive Attack', 'Elizabeth Fraser'],
                    album: 'Mezzanine',
                },
                recent: recent(MIN),
            }),
        );
        const heading = await screen.findByRole('heading', {
            name: /current vibe/i,
        });
        expect(heading.querySelector('.now-playing-eq')).toBeTruthy();
        expect(screen.getByText('Teardrop')).toBeTruthy();
        expect(
            screen.getByText(/by Massive Attack, Elizabeth Fraser/),
        ).toBeTruthy();
        expect(screen.getByText(/· Mezzanine/)).toBeTruthy();
        expect(screen.queryByText('Song 1')).toBeNull();
    });

    it('lists the most recent listens, newest first, when nothing plays', async () => {
        renderWith(json({ nowPlaying: null, recent: recent(12 * MIN) }));
        await screen.findByRole('heading', { name: 'My most recent listens' });
        const items = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(items).toHaveLength(5);
        expect(items[0].textContent).toContain('Song 1');
        expect(items[0].textContent).toContain('12 minutes ago');
        expect(
            items[0].querySelector('time')?.getAttribute('dateTime'),
        ).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('says it has been quiet when the newest listen is over a week old', async () => {
        renderWith(json({ nowPlaying: null, recent: recent(9 * DAY) }));
        expect(
            await screen.findByRole('heading', { name: /been quiet lately/i }),
        ).toBeTruthy();
    });

    it.each([
        [
            'nothing plays and there is no history',
            json({ nowPlaying: null, recent: [] }),
        ],
        ['the read fails', json({ error: 'x' }, 502)],
    ])('renders nothing when %s', async (_why, response) => {
        const { container, fetchMock } = renderWith(response);
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 0));
        expect(container.innerHTML).toBe('');
    });
});

describe('timeAgo', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    it.each([
        [20_000, 'just now'],
        [12 * MIN, '12 minutes ago'],
        [3 * 60 * MIN, '3 hours ago'],
        [DAY + 60 * MIN, 'yesterday'],
        [9 * DAY, 'last week'],
    ])('%i ms ago reads "%s"', (ms, text) => {
        expect(timeAgo(new Date(now - ms).toISOString(), now)).toBe(text);
    });
});
