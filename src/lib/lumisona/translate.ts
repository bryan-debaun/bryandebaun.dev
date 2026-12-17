import 'server-only';
import {
    type Dictionary,
    parseDictionary,
    translate,
} from '@bryandebaun/lumisona';
import cmu from '@bryandebaun/lumisona/cmu.txt';
import type { LumisonaTranslation, LumisonaWord } from './types';

let dictionary: Dictionary | undefined;

/**
 * The CMU Pronouncing Dictionary. It's 3 MB, so it stays on the server and is
 * parsed once. `turbopack.rules` in next.config.ts bundles it as text: a file
 * read through node_modules would miss pnpm's links once deployed.
 */
function getDictionary(): Dictionary {
    dictionary ??= parseDictionary(cmu);
    return dictionary;
}

/** The plain letters the dictionary is written in: no accents, straight apostrophes. */
const plain = (text: string): string =>
    text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'");

function translateWord(word: string): LumisonaWord[] {
    const { ipa, guessed } = translate(plain(word), getDictionary());
    // The dictionary has some hyphenated words. Any other is read as its parts.
    if (guessed && word.includes('-')) {
        return word.split('-').filter(Boolean).flatMap(translateWord);
    }
    return [{ word, ipa, guessed }];
}

/** English text to the script's sounds, word by word. */
export function translateText(text: string): LumisonaTranslation {
    const typed = text
        .split(/[\s–—/]+/)
        .map((piece) => piece.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
        .filter(Boolean)
        .flatMap(translateWord);
    return {
        words: typed.filter(({ ipa }) => ipa),
        skipped: typed.filter(({ ipa }) => !ipa).map(({ word }) => word),
    };
}
