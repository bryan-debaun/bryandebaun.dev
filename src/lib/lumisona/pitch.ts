/** A pitch to reach at a time, in semitones above the recording's own middle pitch. */
export interface PitchPoint {
    /** Seconds from the start. */
    at: number;
    semitones: number;
}

const FRAME = 0.01;
const LOWEST = 75;
const HIGHEST = 400;
/** How well a stretch must repeat itself to count as voiced. */
const VOICED = 0.5;
/** Anything quieter than this share of the loudest moment is background, not voice. */
const QUIET = 0.13;

const median = (values: readonly number[]): number =>
    values.toSorted((a, b) => a - b)[values.length >> 1];

/** The lag in samples, within a range, at which the sound around a sample best repeats, or 0 if it doesn't. */
function periodAt(
    samples: Float32Array,
    center: number,
    shortest: number,
    longest: number,
): number {
    const half = longest;
    const from = center - half;
    if (from < 0 || center + half + longest >= samples.length) return 0;
    let best = 0;
    let bestScore = VOICED;
    for (let lag = shortest; lag <= longest; lag++) {
        let product = 0;
        let here = 1e-4;
        let there = 1e-4;
        for (let i = from; i < center + half; i += 2) {
            const a = samples[i];
            const b = samples[i + lag];
            product += a * b;
            here += a * a;
            there += b * b;
        }
        // Twice the period repeats just as well, so prefer the shorter one.
        const score =
            product / Math.sqrt(here * there) - (0.06 * lag) / longest;
        if (score > bestScore) {
            best = lag;
            bestScore = score;
        }
    }
    return best;
}

/** The period in samples every 10 ms, 0 where there's no voice. */
export function trackPeriods(samples: Float32Array, rate: number): number[] {
    const step = Math.round(rate * FRAME);
    const levels = Array.from(
        { length: Math.ceil(samples.length / step) },
        (_, i) => {
            const around = samples.subarray(
                Math.max(0, (i - 1) * step),
                (i + 1) * step,
            );
            return Math.sqrt(
                around.reduce((sum, v) => sum + v * v, 0) / around.length,
            );
        },
    );
    const quiet = QUIET * Math.max(...levels);
    const track = (low: number, high: number) =>
        levels.map((level, i) =>
            level > quiet
                ? periodAt(
                      samples,
                      i * step,
                      Math.floor(rate / high),
                      Math.ceil(rate / low),
                  )
                : 0,
        );
    const first = track(LOWEST, HIGHEST).filter(Boolean);
    if (first.length === 0) return [];
    // A second look near the speaker's middle pitch settles octave mistakes.
    const middle = rate / median(first);
    return track(middle / 1.6, middle * 1.6);
}

interface Run {
    from: number;
    to: number;
}

/** Stretches of voice at least 30 ms long, in frames. */
function voicedRuns(periods: readonly number[]): Run[] {
    const runs: Run[] = [];
    let from = -1;
    for (let i = 0; i <= periods.length; i++) {
        if (periods[i]) {
            if (from < 0) from = i;
        } else if (from >= 0) {
            if (i - from >= 3) runs.push({ from, to: i - 1 });
            from = -1;
        }
    }
    return runs;
}

/** One mark per cycle of the voice, each on the cycle's peak. */
function markCycles(
    samples: Float32Array,
    { from, to }: Run,
    periods: readonly number[],
    step: number,
): number[] {
    const start = from * step;
    const end = Math.min(samples.length - 1, to * step);
    const period = (at: number) =>
        periods[Math.min(to, Math.max(from, Math.round(at / step)))];
    let sign = 1;
    let loudest = start;
    for (let i = start; i <= end; i++) {
        if (Math.abs(samples[i]) > Math.abs(samples[loudest])) loudest = i;
    }
    if (samples[loudest] < 0) sign = -1;
    const peakNear = (at: number, reach: number) => {
        let peak = Math.round(at);
        for (
            let i = Math.max(0, Math.ceil(at - reach));
            i <= Math.min(samples.length - 1, at + reach);
            i++
        ) {
            if (samples[i] * sign > samples[peak] * sign) peak = i;
        }
        return peak;
    };
    const marks = [loudest];
    for (const direction of [-1, 1]) {
        let at = loudest;
        for (;;) {
            const length = period(at);
            const next = at + direction * length;
            if (next < start || next > end) break;
            at = peakNear(next, length * 0.15);
            if (direction < 0) marks.unshift(at);
            else marks.push(at);
        }
    }
    return marks;
}

/**
 * Gives a recording of a voice a new melody, keeping its length and its
 * character. Each cycle of the voice is cut out and laid down again nearer to
 * or farther from its neighbors (TD-PSOLA). Between points the pitch glides.
 */
export function setPitch(
    samples: Float32Array,
    rate: number,
    points: readonly PitchPoint[],
): Float32Array {
    const periods = trackPeriods(samples, rate);
    const voiced = periods.filter(Boolean);
    if (voiced.length === 0 || points.length === 0) return samples;
    const middle = median(voiced);
    const periodWanted = (sample: number): number => {
        const at = sample / rate;
        const after = points.findIndex((p) => p.at > at);
        let { semitones } = points[after <= 0 ? 0 : after - 1];
        if (after === -1) semitones = points[points.length - 1].semitones;
        else if (after > 0) {
            const [a, b] = [points[after - 1], points[after]];
            semitones +=
                ((b.semitones - a.semitones) * (at - a.at)) / (b.at - a.at);
        }
        return middle / 2 ** (semitones / 12);
    };

    const step = Math.round(rate * FRAME);
    const result = samples.slice();
    for (const run of voicedRuns(periods)) {
        const marks = markCycles(samples, run, periods, step);
        if (marks.length < 3) continue;
        const first = marks[0];
        const last = marks[marks.length - 1];
        // The original fades out over the first cycle and back in over the last.
        const fadeIn = marks[1] - first;
        const fadeOut = last - marks[marks.length - 2];
        for (let i = first; i <= last; i++) {
            result[i] =
                samples[i] *
                Math.max(0, 1 - (i - first) / fadeIn, 1 - (last - i) / fadeOut);
        }
        let nearest = 0;
        for (let at = first; at <= last; ) {
            const wanted = periodWanted(at);
            while (
                nearest < marks.length - 1 &&
                Math.abs(marks[nearest + 1] - at) <
                    Math.abs(marks[nearest] - at)
            ) {
                nearest++;
            }
            const mark = marks[nearest];
            const before = mark - (marks[nearest - 1] ?? mark - fadeIn);
            const after = (marks[nearest + 1] ?? mark + fadeOut) - mark;
            const left = Math.round(Math.min(before, wanted));
            const right = Math.round(Math.min(after, wanted));
            const to = Math.round(at);
            for (let i = -left; i < right; i++) {
                const target = to + i;
                if (target < first || target > last) continue;
                const window =
                    0.5 +
                    0.5 * Math.cos((Math.PI * i) / (i < 0 ? left : right));
                const edge = Math.min(
                    1,
                    (target - first) / fadeIn,
                    (last - target) / fadeOut,
                );
                result[target] += (samples[mark + i] ?? 0) * window * edge;
            }
            at += wanted;
        }
    }
    return result;
}
