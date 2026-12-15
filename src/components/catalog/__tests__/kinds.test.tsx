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
import type { ContentCreator, Movie, VideoGame } from '@bryandebaun/mcp-client';

vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
    useRouter: () => ({ push: vi.fn() }),
}));

import { CreatorsTable } from '../creators';
import { GamesTable } from '../games';
import { MoviesTable } from '../movies';

const stamp = { createdAt: '', updatedAt: '' };
let sent: { url: string; method: string; body?: unknown }[];

function wrap(ui: ReactNode) {
    const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
    sent = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit = {}) => {
            const method = init.method ?? 'GET';
            const body = init.body ? JSON.parse(String(init.body)) : undefined;
            sent.push({ url, method, body });
            if (method === 'GET') return new Response('{"x":[]}');
            return new Response(JSON.stringify({ id: 1, ...body }), {
                status: method === 'POST' ? 201 : 200,
            });
        }),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('MoviesTable', () => {
    const movie: Movie = {
        id: 3,
        title: 'Arrival',
        status: 'COMPLETED',
        rating: 10,
        ...stamp,
    };

    it('links each movie to /movies/[id]', () => {
        wrap(<MoviesTable movies={[movie]} />);
        expect(
            screen.getByRole('link', { name: 'Arrival' }).getAttribute('href'),
        ).toBe('/movies/3');
    });

    it('edits through /api/admin/movies/[id] without an id in the body', async () => {
        wrap(<MoviesTable movies={[movie]} isAdmin />);
        fireEvent.click(screen.getByRole('button', { name: 'Edit Arrival' }));
        fireEvent.change(screen.getByLabelText('IMDb ID'), {
            target: { value: 'tt2543164' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(sent.find((c) => c.method === 'PATCH')).toEqual({
            url: '/api/admin/movies/3',
            method: 'PATCH',
            body: {
                title: 'Arrival',
                status: 'COMPLETED',
                imdbId: 'tt2543164',
                rating: 10,
                seriesId: null,
                seriesPosition: null,
            },
        });
    });
});

describe('GamesTable', () => {
    it('shows the platforms and requires at least one on create (mcp-server#233)', async () => {
        const game: VideoGame = {
            id: 5,
            title: 'Outer Wilds',
            platforms: ['PlayStation', 'PC'],
            platform: 'PlayStation',
            status: 'COMPLETED',
            ...stamp,
        };
        wrap(<GamesTable games={[game]} isAdmin />);
        expect(screen.getAllByText('PlayStation, PC').length).toBeGreaterThan(
            0,
        );

        fireEvent.click(screen.getByRole('button', { name: '+ New Game' }));
        fireEvent.change(
            screen.getByLabelText(/title/i, { selector: 'input' }),
            {
                target: { value: 'Tunic' },
            },
        );
        fireEvent.submit(screen.getByRole('button', { name: 'Create' }));
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Platforms: choose at least one.',
        );
        expect(sent.filter((c) => c.method !== 'GET')).toEqual([]);

        // Only the platforms the server accepts are offered, as toggles.
        const platforms = screen.getByRole('group', {
            name: 'Game platforms',
        });
        const pc = within(platforms).getByRole('button', { name: 'PC' });
        const xbox = within(platforms).getByRole('button', { name: 'Xbox' });
        fireEvent.click(pc);
        fireEvent.click(xbox);
        expect(pc.getAttribute('aria-pressed')).toBe('true');
        // Toggled off and on again: still sent in the server's order.
        fireEvent.click(pc);
        expect(pc.getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(pc);
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(sent.find((c) => c.method === 'POST')).toEqual({
            url: '/api/admin/games',
            method: 'POST',
            body: {
                title: 'Tunic',
                platforms: ['Xbox', 'PC'],
                status: 'NOT_STARTED',
            },
        });
    });
});

describe('CreatorsTable', () => {
    const creator = (website?: string): ContentCreator => ({
        id: 8,
        name: 'Some Channel',
        website,
        ...stamp,
    });

    it('links the name to /creators/[id] and the website out', () => {
        wrap(<CreatorsTable creators={[creator('https://example.com/')]} />);
        expect(
            screen
                .getByRole('link', { name: 'Some Channel' })
                .getAttribute('href'),
        ).toBe('/creators/8');
        const site = screen.getByRole('link', { name: 'example.com' });
        expect(site.getAttribute('href')).toBe('https://example.com/');
        expect(site.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it('never turns a non-web URL into a link', () => {
        wrap(<CreatorsTable creators={[creator('javascript:alert(1)')]} />);
        expect(screen.getByText('javascript:alert(1)').tagName).not.toBe('A');
    });

    it('has no status or rating', () => {
        wrap(<CreatorsTable creators={[creator()]} isAdmin />);
        expect(screen.queryByText('Rating')).toBeNull();
        expect(screen.queryByText('Status')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: '+ New Creator' }));
        expect(screen.queryByRole('group', { name: /rating/i })).toBeNull();
    });
});
