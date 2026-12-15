import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
    AlbumDraft,
    BookDraft,
    MovieDraft,
    VideoGameDraft,
} from '@bryandebaun/mcp-client';
import {
    albumDraftValues,
    bookDraftValues,
    fetchDraft,
    fetchSuggestions,
    fillEmpty,
    gameDraftValues,
    LookupError,
    movieDraftValues,
} from '../lookup';

const source = { name: 'TMDB' as const, id: '1', url: 'https://x' };

describe('fillEmpty (#213)', () => {
    it('fills empty fields and never overwrites what was typed', () => {
        expect(
            fillEmpty(
                {
                    title: 'Dune',
                    description: '',
                    isbn: '  ',
                    authors: [],
                    rating: null,
                    status: 'COMPLETED',
                },
                {
                    title: 'Dune (Deluxe)',
                    description: 'Arrakis.',
                    isbn: '9780441172719',
                    authors: ['Frank Herbert'],
                    status: 'NOT_STARTED',
                },
            ),
        ).toEqual({
            title: 'Dune',
            description: 'Arrakis.',
            isbn: '9780441172719',
            authors: ['Frank Herbert'],
            rating: null,
            status: 'COMPLETED',
        });
    });

    it('leaves a field empty when the lookup has nothing for it', () => {
        expect(fillEmpty({ imdbId: '' }, { imdbId: '' })).toEqual({
            imdbId: '',
        });
    });
});

describe('draft values', () => {
    it('a book: date as a date input wants it, authors by name', () => {
        const draft: BookDraft = {
            title: 'Dune',
            description: null,
            isbn: '9780441172719',
            publishedAt: '1965-01-01',
            authors: ['Frank Herbert'],
            coverUrl: null,
            source: { ...source, name: 'Open Library' },
        };
        expect(bookDraftValues(draft)).toEqual({
            title: 'Dune',
            description: '',
            isbn: '9780441172719',
            publishedAt: '1965-01-01',
            authors: ['Frank Herbert'],
        });
    });

    it('a movie: its TMDB and IMDb ids', () => {
        const draft: MovieDraft = {
            title: 'Heat',
            description: 'Thief.',
            releasedAt: '1995-12-15',
            tmdbId: '949',
            imdbId: null,
            directors: ['Michael Mann'],
            posterUrl: null,
            source,
        };
        expect(movieDraftValues(draft)).toEqual({
            title: 'Heat',
            description: 'Thief.',
            releasedAt: '1995-12-15',
            tmdbId: '949',
            imdbId: '',
        });
    });

    it('a game: every platform the draft lists (mcp-server#233)', () => {
        const draft = (platforms: VideoGameDraft['platforms']) =>
            ({
                title: 'Hades',
                description: null,
                releasedAt: '2020-09-17',
                igdbId: '113112',
                platforms,
                developers: [],
                coverUrl: null,
                source: { ...source, name: 'IGDB' },
            }) satisfies VideoGameDraft;
        expect(gameDraftValues(draft(['PC'])).platforms).toEqual(['PC']);
        expect(gameDraftValues(draft(['Xbox', 'PC'])).platforms).toEqual([
            'Xbox',
            'PC',
        ]);
        expect(gameDraftValues(draft([])).platforms).toEqual([]);
    });
});

describe('album draft values (#205)', () => {
    it('type, artists by name, release day and cover', () => {
        const draft: AlbumDraft = {
            title: 'Kid A',
            albumType: 'ALBUM',
            releasedAt: '2000-10-02',
            musicbrainzId: 'b1392450-e666-3926-a536-22c65f834433',
            upc: null,
            spotifyId: null,
            artists: ['Radiohead'],
            coverUrl: 'https://coverartarchive.org/x.jpg',
            source: { ...source, name: 'MusicBrainz' },
        };
        expect(albumDraftValues(draft)).toEqual({
            title: 'Kid A',
            albumType: 'ALBUM',
            releasedAt: '2000-10-02',
            artists: ['Radiohead'],
            coverUrl: 'https://coverartarchive.org/x.jpg',
            musicbrainzId: 'b1392450-e666-3926-a536-22c65f834433',
            upc: '',
            spotifyId: '',
        });
        expect(albumDraftValues({ ...draft, coverUrl: null }).coverUrl).toBe(
            '',
        );
        // Found by Spotify link (mcp-server#284): both ids come back.
        expect(
            albumDraftValues({
                ...draft,
                upc: '634904032425',
                spotifyId: '5vkqYmiPBYLaalcmjujWxK',
            }),
        ).toMatchObject({
            upc: '634904032425',
            spotifyId: '5vkqYmiPBYLaalcmjujWxK',
        });
    });
});

describe('fetching through the admin routes', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('asks the kind’s suggest route with the query encoded', async () => {
        const fetchMock = vi.fn(
            async (_url: string) =>
                new Response('{"suggestions":[{"title":"Heat"}]}'),
        );
        vi.stubGlobal('fetch', fetchMock);
        const found = await fetchSuggestions('movies', 'heat & dust');
        expect(found).toEqual([{ title: 'Heat' }]);
        expect(fetchMock.mock.calls[0][0]).toBe(
            '/api/admin/movies/suggest?q=heat%20%26%20dust',
        );
    });

    it('a failure is a LookupError with the route’s status and message', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response('{"error":"Book not found"}', { status: 404 }),
            ),
        );
        const err = await fetchDraft('books', 'isbn', '978-0').catch(
            (e: unknown) => e,
        );
        expect(err).toBeInstanceOf(LookupError);
        expect(err).toMatchObject({ status: 404, message: 'Book not found' });
    });
});
