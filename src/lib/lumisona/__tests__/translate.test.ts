import { describe, expect, it, vi } from 'vitest';
import { translateText } from '../translate';

vi.mock('server-only', () => ({}));

const wordsOf = (text: string) =>
    translateText(text).words.map(({ word }) => word);

describe('translateText', () => {
    it('finds words in the dictionary, whatever surrounds them', () => {
        expect(translateText('(River), “grace”!')).toEqual({
            words: [
                { word: 'River', ipa: 'ri3fœr', guessed: false },
                { word: 'grace', ipa: 'ʄrœ3s', guessed: false },
            ],
            skipped: [],
        });
    });

    it('marks a word the dictionary lacks as a guess', () => {
        const [word] = translateText('zorblax').words;
        expect(word.guessed).toBe(true);
        expect(word.ipa).not.toBe('');
    });

    it('reads accents and curly apostrophes as plain letters', () => {
        const { words } = translateText('café don’t');
        expect(words.map(({ word }) => word)).toEqual(['café', 'don’t']);
        expect(words.some(({ guessed }) => guessed)).toBe(false);
    });

    it('splits a hyphenated word only when the dictionary lacks it', () => {
        expect(wordsOf('well-known ice-dragon')).toEqual([
            'well-known',
            'ice',
            'dragon',
        ]);
    });

    it('reports pieces that have no sounds, and drops bare punctuation', () => {
        expect(translateText('42 … – river').skipped).toEqual(['42']);
        expect(translateText('   ')).toEqual({ words: [], skipped: [] });
    });
});
