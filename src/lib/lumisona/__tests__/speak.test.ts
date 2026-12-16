import { CONSONANTS, VOWELS } from '@bryandebaun/lumisona';
import { describe, expect, it, vi } from 'vitest';
import { speak, toPhonemes } from '../speak';

vi.mock('server-only', () => ({}));

const HEADER = 44;
const RATE = 22050;

async function samplesOf(...words: string[]): Promise<Int16Array> {
    const wav = await speak(words);
    return new Int16Array(wav.buffer.slice(HEADER));
}

/** The pitch, in Hz, of a tenth of a second starting at `from`: the shift at which the wave best matches itself. */
function pitchAt(samples: Int16Array, from: number): number {
    const start = Math.round(from * RATE);
    let best = { lag: 0, match: Number.NEGATIVE_INFINITY };
    for (let lag = Math.round(RATE / 160); lag < RATE / 65; lag++) {
        let match = 0;
        for (let i = start; i < start + RATE / 20; i++) {
            match += samples[i] * samples[i + lag];
        }
        if (match > best.match) best = { lag, match };
    }
    return RATE / best.lag;
}

describe('toPhonemes', () => {
    it('names every sound, and says a vowel without a tone as mid', () => {
        expect(toPhonemes(['ri3fœr', 'θə'])).toBe('r|i|3|f|W|2|r T|@|2');
    });
});

describe('speak', () => {
    it('returns a WAV file', async () => {
        const wav = Buffer.from(await speak(['ri3fœr']));
        expect(wav.toString('latin1', 0, 4)).toBe('RIFF');
        expect(wav.readUInt32LE(24)).toBe(RATE);
        expect(wav.readUInt32LE(40)).toBe(wav.length - HEADER);
    });

    it.each(Object.keys(CONSONANTS))('sounds the consonant %s', async (c) => {
        const without = await samplesOf('o');
        const with_ = await samplesOf(`${c}o`);
        expect(with_.length).toBeGreaterThan(without.length);
    });

    it('gives every vowel its own sound', async () => {
        const said = await Promise.all(
            Object.keys(VOWELS).map(async (v) =>
                (await samplesOf(v)).slice(2000, 4000).join(),
            ),
        );
        expect(new Set(said).size).toBe(said.length);
    });

    it('says the tones: low, mid and high apart, rising up, falling down', async () => {
        const [low, mid, high, rising, falling] = await Promise.all(
            [1, 2, 3, 4, 5].map((tone) => samplesOf(`mo${tone}`)),
        );
        const level = (samples: Int16Array) => pitchAt(samples, 0.16);
        expect(level(mid)).toBeGreaterThan(level(low) + 5);
        expect(level(high)).toBeGreaterThan(level(mid) + 5);
        expect(pitchAt(rising, 0.24)).toBeGreaterThan(
            pitchAt(rising, 0.08) + 5,
        );
        expect(pitchAt(falling, 0.24)).toBeLessThan(pitchAt(falling, 0.08) - 5);
    });

    it('never reaches full volume, where it would distort', async () => {
        const samples = await samplesOf('ǀæ4rœʄli3f', 'kʼæ3', 'ʃɒ3');
        const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        expect(peak).toBeGreaterThan(8000);
        expect(peak).toBeLessThan(32000);
    });
});
