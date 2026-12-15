import { beforeEach, describe, expect, it, vi } from 'vitest';

const getBook = vi.fn();
const getMovie = vi.fn();
const getVideoGame = vi.fn();
vi.mock('@/lib/catalog/server', () => ({
    getBook: (id: number) => getBook(id),
    getMovie: (id: number) => getMovie(id),
    getVideoGame: (id: number) => getVideoGame(id),
}));
const warn = vi.fn();
vi.mock('@/lib/logger', () => ({
    logger: { warn: (...a: unknown[]) => warn(...a) },
}));

import { libraryEntriesFor } from '../article-library';

beforeEach(() => {
    for (const fn of [getBook, getMovie, getVideoGame, warn]) fn.mockReset();
});

describe('libraryEntriesFor (#203)', () => {
    it('reads each card once and shapes what it shows', async () => {
        getBook.mockResolvedValue({
            id: 82,
            title: 'The Dispossessed',
            publishedAt: '1974-05-01',
            authors: [{ id: 1, name: 'Ursula K. Le Guin' }],
            rating: 9,
        });
        getMovie.mockResolvedValue({
            id: 7,
            title: 'Arrival',
            releasedAt: '2016-11-11',
        });
        getVideoGame.mockResolvedValue({
            id: 5,
            title: 'Outer Wilds',
            platforms: ['PlayStation', 'PC'],
            platform: 'PlayStation',
            releasedAt: '2019-05-28',
            rating: null,
        });

        const entries = await libraryEntriesFor(
            '::book{id=82}\n\n::movie{id=7}\n\n::game{id=5}\n\n::book{id=82}',
        );

        expect(getBook).toHaveBeenCalledTimes(1);
        expect(entries).toEqual({
            'book:82': {
                kind: 'book',
                id: 82,
                href: '/books/82',
                title: 'The Dispossessed',
                detail: 'Ursula K. Le Guin · 1974',
                rating: 9,
            },
            'movie:7': {
                kind: 'movie',
                id: 7,
                href: '/movies/7',
                title: 'Arrival',
                detail: '2016',
                rating: null,
            },
            'game:5': {
                kind: 'game',
                id: 5,
                href: '/games/5',
                title: 'Outer Wilds',
                detail: 'PlayStation, PC · 2019',
                rating: null,
            },
        });
    });

    it('leaves out an entry the library does not have', async () => {
        getBook.mockResolvedValue(null);
        expect(await libraryEntriesFor('::book{id=404}')).toEqual({});
    });

    it('leaves out, and logs, an entry that could not be read', async () => {
        getBook.mockRejectedValue(new Error('upstream 503'));
        getMovie.mockResolvedValue({ id: 7, title: 'Arrival' });
        const entries = await libraryEntriesFor(
            '::book{id=1}\n\n::movie{id=7}',
        );
        expect(Object.keys(entries)).toEqual(['movie:7']);
        expect(warn).toHaveBeenCalledWith('article card: library read failed', {
            ref: 'book:1',
            error: 'upstream 503',
        });
    });

    it('reads nothing for a body without cards', async () => {
        expect(await libraryEntriesFor('Just prose.')).toEqual({});
        expect(getBook).not.toHaveBeenCalled();
    });
});
