/** The longest text the translator takes, in characters. */
export const MAX_TEXT = 120;

/** One English word, turned into the script's sounds. */
export interface LumisonaWord {
    /** As it was typed, without the punctuation around it. */
    word: string;
    /** Its sounds, with a digit after each vowel that has a tone. */
    ipa: string;
    /** True when the dictionary doesn't have the word, so its sounds were guessed from its letters. */
    guessed: boolean;
}

/** The body of `GET /api/lumisona`. */
export interface LumisonaTranslation {
    words: LumisonaWord[];
    /** Typed pieces with no sounds to write, such as numbers. */
    skipped: string[];
}
