import { describe, expect, it } from 'vitest';
import { setPitch, trackPeriods } from '../pitch';

const RATE = 24_000;

/** A buzz with a voice's overtones, between two silences of a tenth of a second. */
function buzz(hertz: number, seconds = 0.5): Float32Array {
    const quiet = RATE / 10;
    const samples = new Float32Array(seconds * RATE + 2 * quiet);
    for (let i = 0; i < seconds * RATE; i++) {
        for (let k = 1; k <= 8; k++) {
            samples[quiet + i] +=
                (0.2 / k) * Math.sin((2 * Math.PI * hertz * k * i) / RATE);
        }
    }
    return samples;
}

const pitchAt = (samples: Float32Array, seconds: number): number =>
    RATE / trackPeriods(samples, RATE)[Math.round(seconds * 100)];

/** Within 3%, which is half a semitone. */
const near = (actual: number, expected: number) =>
    expect(Math.abs(actual / expected - 1)).toBeLessThan(0.03);

describe('trackPeriods', () => {
    it.each([95, 150, 240])('finds a voice at %d Hz', (hertz) => {
        near(pitchAt(buzz(hertz), 0.35), hertz);
    });

    it('is not thrown by a faint sound after the voice', () => {
        const faint = buzz(380, 1.5).map((v) => v / 12);
        const samples = Float32Array.of(...buzz(180, 0.3), ...faint);
        near(pitchAt(samples, 0.25), 180);
        expect(pitchAt(samples, 1.2)).toBe(Number.POSITIVE_INFINITY);
    });

    it('finds none in silence', () => {
        expect(trackPeriods(new Float32Array(RATE), RATE)).toEqual([]);
    });
});

describe('setPitch', () => {
    it.each([-4, 0, 4])('moves the voice %d semitones', (semitones) => {
        const moved = setPitch(buzz(200), RATE, [{ at: 0, semitones }]);
        near(pitchAt(moved, 0.35), 200 * 2 ** (semitones / 12));
    });

    it('glides between points', () => {
        const moved = setPitch(buzz(200), RATE, [
            { at: 0.15, semitones: -4 },
            { at: 0.55, semitones: 4 },
        ]);
        near(pitchAt(moved, 0.35), 200);
        expect(pitchAt(moved, 0.2)).toBeLessThan(175);
        expect(pitchAt(moved, 0.5)).toBeGreaterThan(228);
    });

    it('keeps the length, and what has no voice in it', () => {
        const samples = buzz(200);
        const moved = setPitch(samples, RATE, [{ at: 0, semitones: 4 }]);
        expect(moved).toHaveLength(samples.length);
        expect(moved.slice(0, RATE / 20)).toEqual(samples.slice(0, RATE / 20));
        expect(moved.some(Number.isNaN)).toBe(false);
    });
});
