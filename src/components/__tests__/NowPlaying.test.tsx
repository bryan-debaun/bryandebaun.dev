import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NowPlaying from '../NowPlaying';

function renderWith(response: Response) {
    const fetchMock = vi.fn(async () => response);
    vi.stubGlobal('fetch', fetchMock);
    const qc = new QueryClient();
    const view = render(
        <QueryClientProvider client={qc}>
            <NowPlaying />
        </QueryClientProvider>,
    );
    return { ...view, fetchMock };
}

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('NowPlaying', () => {
    it('shows the track, artists and album while something plays', async () => {
        renderWith(
            json({
                nowPlaying: {
                    title: 'Teardrop',
                    artists: ['Massive Attack', 'Elizabeth Fraser'],
                    album: 'Mezzanine',
                },
            }),
        );
        expect(
            await screen.findByRole('heading', { name: 'Now Playing' }),
        ).toBeTruthy();
        expect(screen.getByText('Teardrop')).toBeTruthy();
        expect(
            screen.getByText(/by Massive Attack, Elizabeth Fraser/),
        ).toBeTruthy();
        expect(screen.getByText(/· Mezzanine/)).toBeTruthy();
    });

    it.each([
        ['nothing is playing', json({ nowPlaying: null })],
        ['the read fails', json({ error: 'x' }, 502)],
    ])('renders nothing when %s', async (_why, response) => {
        const { container, fetchMock } = renderWith(response);
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 0));
        expect(container.innerHTML).toBe('');
    });
});
