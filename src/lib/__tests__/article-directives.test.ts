import { describe, expect, it } from 'vitest';
import {
    collectLibraryRefs,
    libraryHref,
    libraryKey,
    MAX_LIBRARY_CARDS,
} from '../article-directives';

describe('collectLibraryRefs (#203)', () => {
    it('finds each card once, in order, including inside callouts', () => {
        const body = [
            '::book{id=82}',
            ':::note',
            '::movie{id=7}',
            ':::',
            '::book{id=82}',
            '::game{id=5}',
        ].join('\n\n');
        expect(collectLibraryRefs(body)).toEqual([
            { kind: 'book', id: 82 },
            { kind: 'movie', id: 7 },
            { kind: 'game', id: 5 },
        ]);
    });

    it('reads the `{#82}` form the visual editor writes (#202)', () => {
        expect(collectLibraryRefs('::book{#82}\n\n::game{#5}')).toEqual([
            { kind: 'book', id: 82 },
            { kind: 'game', id: 5 },
        ]);
    });

    it('skips what would not render as a card', () => {
        const body = [
            '::book',
            '::book{id=0}',
            '::book{id=-3}',
            '::book{id=4.5}',
            '::album{id=3}',
            'Inline :book{id=9} is not a card.',
        ].join('\n\n');
        expect(collectLibraryRefs(body)).toEqual([]);
    });

    it(`looks up at most ${MAX_LIBRARY_CARDS} cards`, () => {
        const body = Array.from(
            { length: MAX_LIBRARY_CARDS + 5 },
            (_, i) => `::book{id=${i + 1}}`,
        ).join('\n\n');
        expect(collectLibraryRefs(body)).toHaveLength(MAX_LIBRARY_CARDS);
    });

    it('keys and links an entry by kind and id', () => {
        expect(libraryKey({ kind: 'game', id: 5 })).toBe('game:5');
        expect(libraryHref({ kind: 'game', id: 5 })).toBe('/games/5');
        expect(libraryHref({ kind: 'movie', id: 7 })).toBe('/movies/7');
    });
});
