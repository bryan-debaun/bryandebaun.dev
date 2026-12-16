import 'server-only';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import {
    type Consonant,
    parseName,
    type Tone,
    type Vowel,
} from '@bryandebaun/lumisona';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { ACCENTS, type Accent, DEFAULT_ACCENT } from './accents';
import { type PitchPoint, setPitch } from './pitch';

/**
 * How the voice knows a sound: not by name but by how it's made, as a list of
 * features (dental, voiced, rounded and so on). These are the numbers of the
 * ones each sound has. ʈʂ is two sounds run together.
 */
const CONSONANTS: Record<Consonant, readonly (readonly number[])[]> = {
    b: [[13, 15, 31, 50, 63]],
    t: [[13, 15, 30, 50, 62]],
    d: [[13, 15, 30, 50, 63]],
    m: [[13, 15, 31, 51, 63]],
    n: [[13, 15, 30, 51, 63]],
    f: [[13, 15, 28, 55, 62]],
    s: [[13, 15, 30, 55, 62]],
    z: [[13, 15, 30, 55, 63]],
    l: [[13, 15, 30, 56, 63]],
    r: [[13, 15, 30, 53, 63]],
    θ: [[13, 15, 22, 55, 62]],
    ʃ: [[13, 15, 23, 55, 62]],
    ʒ: [[13, 15, 23, 55, 63]],
    kʼ: [[13, 15, 24, 50, 60, 62]],
    ʄ: [[13, 15, 25, 57, 63]],
    ʈʂ: [
        [13, 15, 33, 50, 62],
        [13, 15, 33, 55, 62],
    ],
    ǀ: [[13, 15, 22, 59, 62]],
};
const VOWELS: Record<Vowel, readonly number[]> = {
    i: [14, 15, 39, 43, 49, 63],
    œ: [14, 15, 39, 44, 48, 63],
    æ: [14, 15, 39, 46, 49, 63],
    ɵ: [14, 15, 36, 42, 48, 63],
    ə: [14, 15, 36, 41, 49, 63],
    ɐ: [14, 15, 36, 47, 49, 63],
    ɯ: [14, 15, 37, 43, 49, 63],
    o: [14, 15, 37, 42, 48, 63],
    ɒ: [14, 15, 37, 47, 48, 63],
};
const FEATURES = 64;
const SILENCE = [16];
const WORD_GAP = [16, 21];
/** Without a full stop, a word on its own comes out as mush. */
const FULL_STOP = [16, 20];
const END = [16, 17];

/** Where each tone starts and ends, in semitones from the voice's middle. */
const TONES: Record<Tone, readonly [number, number]> = {
    1: [-4, -4],
    2: [0, 0],
    3: [4, 4],
    4: [-3, 4],
    5: [4, -4],
};
/** A vowel without a tone is mid. */
const MID: Tone = 2;

const RATE = 24_000;
/** Above 1 is slower than the voice would choose. */
const SLOWNESS = 1.1;
/** More steps are smoother and slower. */
const MELODY_STEPS = 10;
const SOUND_STEPS = 15;
const PEAK = 0.85;

export interface Sound {
    features: readonly number[];
    /** Set on vowels. */
    tone?: Tone;
}

/** Everything the voice is to say, in order, with the silence around it. */
export function toSounds(words: readonly string[]): Sound[] {
    const sounds: Sound[] = [{ features: SILENCE }];
    words.forEach((ipa, i) => {
        if (i > 0) sounds.push({ features: WORD_GAP });
        for (const { consonant, vowel, tone } of parseName(ipa).segments) {
            if (consonant) {
                for (const features of CONSONANTS[consonant]) {
                    sounds.push({ features });
                }
            }
            if (vowel) {
                sounds.push({ features: VOWELS[vowel], tone: tone ?? MID });
            }
        }
    });
    sounds.push(
        { features: FULL_STOP },
        { features: SILENCE },
        { features: END },
    );
    return sounds;
}

const PARTS = [
    'encode',
    'pitch_step',
    'with_pitch',
    'energy_step',
    'with_energy',
    'duration_step',
    'decode',
    'refine_step',
    'vocode',
] as const;
type Voice = Record<(typeof PARTS)[number], InferenceSession>;

/** `pnpm voice:fetch` puts the model here. */
const MODEL = path.join(process.cwd(), 'voice', 'model');

/**
 * Each part of the model has its own threads. By default, idle ones keep the
 * processor busy so as to start sooner, which slows the other parts down a lot.
 */
const THREADS: InferenceSession.SessionOptions = {
    intraOpNumThreads: Math.min(4, availableParallelism()),
    extra: { session: { intra_op: { allow_spinning: '0' } } },
};

let voice: Promise<Voice> | undefined;

async function openVoice(): Promise<Voice> {
    const sessions = await Promise.all(
        PARTS.map(async (part) => [
            part,
            await InferenceSession.create(
                path.join(MODEL, `${part}.onnx`),
                THREADS,
            ),
        ]),
    );
    return Object.fromEntries(sessions);
}

/** Random numbers that are the same every time, so a word always sounds the same. */
function noise(length: number, size: number): Float32Array {
    let seed = 1;
    const random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    return Float32Array.from(
        { length },
        () =>
            size *
            Math.sqrt(-2 * Math.log(1 - random())) *
            Math.cos(2 * Math.PI * random()),
    );
}

const tensor = (data: Float32Array, ...dims: number[]) =>
    new Tensor('float32', data, dims);

/** Works from noise to a result in small steps, each one the model's idea of where to go next. */
async function flow(
    session: InferenceSession,
    mu: Tensor,
    {
        channels = 1,
        steps,
        size,
        condition,
    }: { channels?: number; steps: number; size: number; condition?: Tensor },
): Promise<Float32Array> {
    const length = mu.dims[2];
    let x = noise(channels * length, size);
    for (let step = 0; step < steps; step++) {
        const { change } = await session.run({
            x: tensor(x, 1, channels, length),
            mu,
            t: tensor(Float32Array.of(step / steps)),
            ...(condition ? { condition } : {}),
        });
        const by = change.data as Float32Array;
        x = x.map((value, i) => value + by[i] / steps);
    }
    return x;
}

/** The model gets the first value and the last two wrong, so they copy their neighbors. */
function mendEnds(curve: Float32Array): Float32Array {
    const { length } = curve;
    curve[0] = curve[1];
    curve[length - 1] = curve[length - 2] = curve[length - 3];
    return curve;
}

/** The sounds as audio, with how many frames each one lasts. */
async function say(
    model: Voice,
    sounds: readonly Sound[],
    accent: Accent,
): Promise<{ wave: Float32Array; frames: number[] }> {
    const count = sounds.length;
    const text = new Float32Array(count * FEATURES);
    sounds.forEach(({ features }, i) => {
        for (const feature of features) text[i * FEATURES + feature] = 1;
    });
    const { encoded, condition, mu } = await model.encode.run({
        text: tensor(text, 1, count, FEATURES),
        accent: new Tensor(
            'int64',
            BigInt64Array.of(BigInt(ACCENTS[accent].id)),
            [1],
        ),
    });

    const melody = { steps: MELODY_STEPS, size: 0.1, condition };
    const pitch = mendEnds(await flow(model.pitch_step, mu, melody));
    const pitched = await model.with_pitch.run({
        encoded,
        curve: tensor(pitch, 1, 1, count),
    });
    const energy = mendEnds(await flow(model.energy_step, pitched.mu, melody));
    const full = await model.with_energy.run({
        encoded: pitched.sum,
        curve: tensor(energy, 1, 1, count),
    });
    const lengths = await flow(model.duration_step, full.mu, melody);
    const frames = sounds.map(({ features }, i) => {
        if (features === WORD_GAP) return 0;
        // A long silence at the start brings in noise.
        const length = i === 0 ? 1 : Math.max(0, Math.ceil(lengths[i]));
        return Math.round(length * SLOWNESS);
    });

    const width = encoded.dims[2];
    const total = frames.reduce((sum, n) => sum + n, 0);
    const stretched = new Float32Array(total * width);
    const perSound = full.sum.data as Float32Array;
    let at = 0;
    frames.forEach((length, i) => {
        const sound = perSound.subarray(i * width, (i + 1) * width);
        for (let n = 0; n < length; n++, at += width) stretched.set(sound, at);
    });
    const rough = await model.decode.run({
        encoded: tensor(stretched, 1, total, width),
        condition,
    });
    const channels = rough.mu.dims[1];
    const refined = await flow(model.refine_step, rough.mu, {
        channels,
        steps: SOUND_STEPS,
        size: 0.2,
    });
    const { wave } = await model.vocode.run({
        frames: tensor(refined, 1, channels, total),
    });
    return { wave: wave.data as Float32Array, frames };
}

/** The melody that puts each vowel on its tone. */
function melodyOf(
    sounds: readonly Sound[],
    frames: readonly number[],
    seconds: number,
): PitchPoint[] {
    const frame = seconds / frames.reduce((sum, n) => sum + n, 0);
    let at = 0;
    return sounds.flatMap(({ tone }, i) => {
        const start = at;
        const length = frames[i] * frame;
        at += length;
        if (!tone || length === 0) return [];
        const [from, to] = TONES[tone];
        return [
            { at: start + 0.2 * length, semitones: from },
            { at: start + 0.85 * length, semitones: to },
        ];
    });
}

/**
 * Fades out once the last word is over. The voice murmurs on for a while, where
 * the full stop and the silence after it are.
 */
function endCleanly(
    samples: Float32Array,
    frames: readonly number[],
): Float32Array {
    const total = frames.reduce((sum, n) => sum + n, 0);
    const after = frames.slice(-3).reduce((sum, n) => sum + n, 0);
    const over = Math.round((samples.length * (total - after)) / total);
    const fadeFrom = over + RATE * 0.05;
    const fade = RATE * 0.1;
    return samples
        .subarray(0, fadeFrom + fade)
        .map((v, i) => v * Math.min(1, 1 - (i - fadeFrom) / fade));
}

/** Samples as a 16-bit mono WAV file, all at the same peak volume. */
function toWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(44 + samples.length * 2);
    const view = new DataView(bytes.buffer);
    const text = (at: number, value: string) =>
        bytes.set(new TextEncoder().encode(value), at);
    text(0, 'RIFF');
    view.setUint32(4, bytes.length - 8, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, RATE, true);
    view.setUint32(28, RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    const loudest = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    const gain = loudest > 0 ? (PEAK * 32_767) / loudest : 0;
    samples.forEach((sample, i) => {
        view.setInt16(44 + i * 2, Math.round(sample * gain), true);
    });
    return bytes;
}

/**
 * Speaks words, given as their sounds, and returns a WAV file. Words with
 * tones are put on them exactly, which the voice alone won't do. Words with
 * none keep the melody the voice gives them.
 */
export async function speak(
    words: readonly string[],
    accent: Accent = DEFAULT_ACCENT,
): Promise<Uint8Array<ArrayBuffer>> {
    voice ??= openVoice();
    const model = await voice.catch((error: unknown) => {
        voice = undefined; // let the next request try again
        throw error;
    });
    const sounds = toSounds(words);
    const { wave, frames } = await say(model, sounds, accent);
    const toned = words.some((ipa) => /[1-5]/.test(ipa));
    return toWav(
        endCleanly(
            toned
                ? setPitch(
                      wave,
                      RATE,
                      melodyOf(sounds, frames, wave.length / RATE),
                  )
                : wave,
            frames,
        ),
    );
}
