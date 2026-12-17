// @vitest-environment node
import { CONSONANTS, VOWELS } from '@bryandebaun/lumisona';
import { describe, expect, it, vi } from 'vitest';
import { trackPeriods } from '../pitch';
import { speak, toSounds } from '../speak';

vi.mock('server-only', () => ({}));

// These run the real voice, which takes a slow machine a few seconds to load.
vi.setConfig({ testTimeout: 60_000 });

const HEADER = 44;
const RATE = 24_000;

async function samplesOf(...args: Parameters<typeof speak>) {
    const wav = await speak(...args);
    return Float32Array.from(
        new Int16Array(wav.buffer.slice(HEADER)),
        (v) => v / 32_768,
    );
}

/** The pitch of each voiced hundredth of a second, in Hz. */
const pitches = (samples: Float32Array): number[] =>
    trackPeriods(samples, RATE)
        .filter(Boolean)
        .map((period) => RATE / period);

describe('toSounds', () => {
    it('knows every sound, each by features of its own', () => {
        const features = [
            ...Object.keys(CONSONANTS),
            ...Object.keys(VOWELS),
        ].map((sound) =>
            JSON.stringify(toSounds([sound]).map((s) => s.features)),
        );
        expect(new Set(features).size).toBe(features.length);
    });

    it('puts a gap between words, and says a vowel without a tone as mid', () => {
        const sounds = toSounds(['ri3fœr', 'θə']);
        // silence, r i f œ r, gap, θ ə, full stop, silence, end
        expect(sounds).toHaveLength(12);
        expect(sounds.map((s) => s.tone).filter(Boolean)).toEqual([3, 2, 2]);
    });
});

describe('speak', () => {
    it('returns a WAV file, loud but short of distorting', async () => {
        const wav = Buffer.from(await speak(['ǀæ4rœʄli3f']));
        expect(wav.toString('latin1', 0, 4)).toBe('RIFF');
        expect(wav.readUInt32LE(24)).toBe(RATE);
        expect(wav.readUInt32LE(40)).toBe(wav.length - HEADER);
        const peak = (await samplesOf(['ǀæ4rœʄli3f'])).reduce(
            (max, v) => Math.max(max, Math.abs(v)),
            0,
        );
        expect(peak).toBeCloseTo(0.85, 2);
    });

    it('says the same thing the same way every time', async () => {
        const [once, again] = [
            await speak(['ri3fœr']),
            await speak(['ri3fœr']),
        ];
        expect(Buffer.from(once).equals(Buffer.from(again))).toBe(true);
    });

    it('says the tones: low, mid and high apart, rising up, falling down', async () => {
        const said: number[][] = [];
        for (const tone of [1, 2, 3, 4, 5]) {
            said.push(pitches(await samplesOf([`lɐ${tone}`])));
        }
        const middle = (all: number[]) =>
            all.toSorted((a, b) => a - b)[all.length >> 1];
        const [low, mid, high, rising, falling] = said;
        // Four semitones apart is 26%.
        expect(middle(mid) / middle(low)).toBeGreaterThan(1.15);
        expect(middle(high) / middle(mid)).toBeGreaterThan(1.15);
        const change = (all: number[]) =>
            all[Math.floor(all.length * 0.7)] /
            all[Math.floor(all.length * 0.3)];
        expect(change(rising)).toBeGreaterThan(1.05);
        expect(change(falling)).toBeLessThan(0.95);
    });

    it('sounds different in another accent', async () => {
        const english = Buffer.from(await speak(['ri3fœr']));
        const hindi = Buffer.from(await speak(['ri3fœr'], 'hin'));
        expect(english.equals(hindi)).toBe(false);
    });
});
