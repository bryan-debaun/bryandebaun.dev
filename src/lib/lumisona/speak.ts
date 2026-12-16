import 'server-only';
import {
    type Consonant,
    parseName,
    type Tone,
    type Vowel,
} from '@bryandebaun/lumisona';
import createEngine, { type VoiceEngine } from '../../../voice/engine.mjs';

/** Each sound's name in the voice (voice/ph_lumisona). */
const CONSONANTS: Record<Consonant, string> = {
    b: 'b',
    t: 't',
    d: 'd',
    m: 'm',
    n: 'n',
    f: 'f',
    s: 's',
    z: 'z',
    l: 'l',
    r: 'r',
    θ: 'T',
    ʃ: 'S',
    ʒ: 'Z',
    kʼ: 'k`',
    ʄ: 'g`',
    ʈʂ: 'C',
    ǀ: 'c',
};
const VOWELS: Record<Vowel, string> = {
    i: 'i',
    œ: 'W',
    æ: '&',
    ɵ: '8',
    ə: '@',
    ɐ: 'a',
    ɯ: 'u-',
    o: 'o',
    ɒ: 'A',
};
/** A vowel without a tone is mid. */
const MID: Tone = 2;

const WORDS_PER_MINUTE = 120;

interface Voice {
    engine: VoiceEngine;
    rate: number;
}
let voice: Promise<Voice> | undefined;

async function openVoice(): Promise<Voice> {
    const engine = await createEngine();
    const rate = engine.ccall(
        'voice_open',
        'number',
        ['number'],
        [WORDS_PER_MINUTE],
    );
    if (!rate) throw new Error("The Lumisona voice didn't load");
    return { engine, rate };
}

/** Words in the voice's own notation, where | keeps neighboring sounds apart. */
export const toPhonemes = (words: readonly string[]): string =>
    words
        .map((ipa) =>
            parseName(ipa)
                .segments.flatMap(({ consonant, vowel, tone }) => [
                    ...(consonant ? [CONSONANTS[consonant]] : []),
                    ...(vowel ? [VOWELS[vowel], String(tone ?? MID)] : []),
                ])
                .join('|'),
        )
        .join(' ');

/** Cuts the silence the engine leaves at the end, down to a tenth of a second. */
function trimEnd(samples: Int16Array, rate: number): Int16Array {
    const last = samples.findLastIndex((sample) => Math.abs(sample) > 100);
    return samples.subarray(0, last + 1 + rate / 10);
}

/** 16-bit mono samples as a WAV file. */
function toWav(samples: Int16Array, rate: number): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(44 + samples.byteLength);
    const view = new DataView(bytes.buffer);
    const text = (at: number, value: string) =>
        bytes.set(new TextEncoder().encode(value), at);
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples.byteLength, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.byteLength, true);
    samples.forEach((sample, i) => view.setInt16(44 + i * 2, sample, true));
    return bytes;
}

/** Speaks words, given as their sounds, and returns a WAV file. */
export async function speak(
    words: readonly string[],
): Promise<Uint8Array<ArrayBuffer>> {
    voice ??= openVoice();
    const { engine, rate } = await voice.catch((error: unknown) => {
        voice = undefined; // let the next request try again
        throw error;
    });
    const count = engine.ccall(
        'voice_speak',
        'number',
        ['string'],
        [`[[${toPhonemes(words)}]]`],
    );
    const start = engine.ccall('voice_samples', 'number', [], []) / 2;
    return toWav(
        trimEnd(engine.HEAP16.subarray(start, start + count), rate),
        rate,
    );
}
