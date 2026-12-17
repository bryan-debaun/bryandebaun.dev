'use client';

import { colorOf } from '@bryandebaun/lumisona';
import { type CSSProperties, useId, useMemo, useRef, useState } from 'react';
import { ACCENTS, type Accent, DEFAULT_ACCENT } from '@/lib/lumisona/accents';
import { downloadPicture } from '@/lib/lumisona/download';
import { composePicture, drawWords, spellWords } from '@/lib/lumisona/draw';
import {
    type LumisonaTranslation,
    type LumisonaWord,
    MAX_TEXT,
} from '@/lib/lumisona/types';
import s from './LumisonaWriter.module.css';
import { useTranslation } from './useTranslation';

const NOTHING: LumisonaTranslation = { words: [], skipped: [] };

/** The color wheel as a CSS gradient, for the base color slider's track. */
const WHEEL = `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => colorOf(i * 30)).join(', ')})`;

/** Pixels per drawing unit: one short word is drawn large, a long text smaller. */
const scaleFor = (totalWidth: number): number =>
    Math.min(2, Math.max(0.8, 760 / totalWidth));

function Toggle({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input
                type="checkbox"
                className="size-5 accent-(--accent)"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
            />
            {label}
        </label>
    );
}

function Slider({
    label,
    value,
    max,
    valueText,
    style,
    onChange,
}: {
    label: string;
    value: number;
    max: number;
    valueText: string;
    style?: CSSProperties;
    onChange: (value: number) => void;
}) {
    const id = useId();
    return (
        <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-sm">
                <label htmlFor={id} className="font-medium">
                    {label}
                </label>
                <span
                    aria-hidden="true"
                    className="font-mono text-xs text-muted-foreground"
                >
                    {valueText}
                </span>
            </div>
            <input
                id={id}
                type="range"
                className={s.range}
                style={style}
                min={0}
                max={max}
                value={value}
                aria-valuetext={valueText}
                onChange={(e) => onChange(Number(e.target.value))}
            />
        </div>
    );
}

const listWords = (words: readonly string[]): string =>
    new Intl.ListFormat('en').format([...new Set(words)]);

/**
 * The script page's tool: type English, see it written. The words are turned
 * into sounds on the server; drawing them happens here, so the controls
 * answer at once.
 */
export default function LumisonaWriter({
    first,
    typeClassName,
}: {
    /** What the page opens with, already translated. */
    first: { text: string; translation: LumisonaTranslation };
    /** The class that sets text in the Lumisona font. */
    typeClassName: string;
}) {
    const inputId = useId();
    const accentId = useId();
    const [typed, setTyped] = useState(first.text);
    const [tones, setTones] = useState(true);
    const [inColor, setInColor] = useState(true);
    const [hue, setHue] = useState(205);
    const [glow, setGlow] = useState(40);
    const [pearl, setPearl] = useState(50);
    const [notice, setNotice] = useState('');
    const [speech, setSpeech] = useState<'idle' | 'loading' | 'playing'>(
        'idle',
    );
    const [accent, setAccent] = useState<Accent>(DEFAULT_ACCENT);
    const panel = useRef<HTMLDivElement>(null);
    const audio = useRef<HTMLAudioElement>(null);

    const { data, isError } = useTranslation(typed, first);
    const { words, skipped } = (typed.trim() && data) || NOTHING;

    const drawings = useMemo(
        () =>
            drawWords(words, {
                tones,
                hue: inColor ? hue : null,
                finish: { glow: glow / 100, pearl: pearl / 100 },
            }),
        [words, tones, inColor, hue, glow, pearl],
    );
    const spellings = spellWords(words, tones);
    const spelling = spellings.join(' ');
    const guessed = words.filter((w: LumisonaWord) => w.guessed);
    const scale = scaleFor(drawings.reduce((sum, d) => sum + d.width, 0));
    const empty = words.length === 0;

    async function listen(as: Accent) {
        const player = audio.current;
        if (!player) return;
        setNotice('Getting the audio ready…');
        setSpeech('loading');
        const text = words.map(({ word }) => word).join(' ');
        player.src = `/api/lumisona/speech?${new URLSearchParams({ text, tones: tones ? '1' : '0', accent: as })}`;
        try {
            await player.play();
        } catch (error) {
            // Stopping before it starts isn't a failure.
            if (error instanceof Error && error.name === 'AbortError') return;
            setSpeech('idle');
            setNotice("That couldn't be played. Try again in a moment.");
        }
    }

    function stop() {
        audio.current?.pause();
        setSpeech('idle');
        setNotice('');
    }

    async function copySpelling() {
        try {
            await navigator.clipboard.writeText(spelling);
            setNotice('Spelling copied.');
        } catch {
            setNotice('Copying was blocked. Select the spelling instead.');
        }
    }

    async function download(type: 'png' | 'svg') {
        if (!panel.current) return;
        // The picture uses the panel's own colors, so it matches what's shown.
        const { color, backgroundColor } = getComputedStyle(panel.current);
        const picture = composePicture(drawings, {
            ink: color,
            background: backgroundColor,
        });
        try {
            await downloadPicture(picture, 'lumisona', type);
            setNotice('');
        } catch {
            setNotice("The image couldn't be made. Try the SVG instead.");
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <div>
                <label
                    htmlFor={inputId}
                    className="block text-sm font-semibold"
                >
                    Write something in English
                </label>
                <input
                    id={inputId}
                    type="text"
                    className="form-input mt-2 w-full text-lg"
                    value={typed}
                    maxLength={MAX_TEXT}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => {
                        setTyped(e.target.value);
                        setNotice('');
                    }}
                />
            </div>

            <div
                ref={panel}
                className={`flex min-h-64 flex-wrap items-center justify-center gap-x-6 gap-y-4 rounded-(--radius) border border-border p-6 ${
                    inColor
                        ? 'bg-(--code-background) text-(--code-foreground)'
                        : 'bg-surface text-foreground'
                }`}
            >
                {drawings.map((drawing, i) => (
                    <div
                        // biome-ignore lint/suspicious/noArrayIndexKey: words repeat, and their order is their identity
                        key={i}
                        role="img"
                        aria-label={spellings[i]}
                        className={`${s.word} max-w-full`}
                        style={{ width: drawing.width * scale }}
                        // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG from our own package, drawn from a fixed set of sounds
                        dangerouslySetInnerHTML={{ __html: drawing.svg }}
                    />
                ))}
                {empty ? (
                    <p className="m-0 text-sm opacity-80">
                        {isError
                            ? "That couldn't be translated just now. Try again in a moment."
                            : 'Your words will appear here.'}
                    </p>
                ) : null}
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-72">
                    <p className="m-0 font-mono text-[0.72rem] uppercase tracking-[0.12em] text-muted-foreground">
                        Spelling
                    </p>
                    <p
                        aria-live="polite"
                        className="m-0 mt-1 min-h-9 break-words text-2xl font-medium"
                    >
                        {spelling}
                    </p>
                    {guessed.length > 0 ? (
                        <p className="m-0 mt-2 text-sm text-muted-foreground">
                            Not in the dictionary, so guessed from the letters:{' '}
                            {listWords(guessed.map(({ word }) => word))}.
                        </p>
                    ) : null}
                    {skipped.length > 0 ? (
                        <p className="m-0 mt-2 text-sm text-muted-foreground">
                            Left out, because only English words can be read:{' '}
                            {listWords(skipped)}.
                        </p>
                    ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                    {/* biome-ignore lint/a11y/useMediaCaption: the spelling beside it is the caption */}
                    <audio
                        ref={audio}
                        onPlaying={() => {
                            setSpeech('playing');
                            setNotice('');
                        }}
                        onEnded={() => setSpeech('idle')}
                    />
                    <label
                        htmlFor={accentId}
                        className="flex items-center gap-2 text-sm font-semibold"
                    >
                        Accent
                        <select
                            id={accentId}
                            className="form-input min-h-11 w-auto font-normal"
                            value={accent}
                            onChange={(e) => {
                                const next = e.target.value as Accent;
                                setAccent(next);
                                // Hear the same words again, to compare.
                                if (speech !== 'idle') listen(next);
                            }}
                        >
                            {Object.entries(ACCENTS).map(([code, { name }]) => (
                                <option key={code} value={code}>
                                    {name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <button
                        type="button"
                        className="btn btn--primary min-h-11 min-w-24"
                        disabled={empty}
                        onClick={() =>
                            speech === 'idle' ? listen(accent) : stop()
                        }
                    >
                        {speech === 'idle' ? 'Listen' : 'Stop'}
                    </button>
                    <button
                        type="button"
                        className="btn min-h-11"
                        disabled={empty}
                        onClick={copySpelling}
                    >
                        Copy spelling
                    </button>
                    <button
                        type="button"
                        className="btn min-h-11"
                        disabled={empty}
                        onClick={() => download('png')}
                    >
                        Download PNG
                    </button>
                    <button
                        type="button"
                        className="btn min-h-11"
                        disabled={empty}
                        onClick={() => download('svg')}
                    >
                        Download SVG
                    </button>
                </div>
            </div>
            <p
                role="status"
                className="m-0 text-sm text-muted-foreground empty:-mt-6"
            >
                {notice}
            </p>

            <fieldset className="m-0 rounded-(--radius) border border-border bg-surface p-5">
                <legend className="px-2 text-sm font-semibold">
                    How it&apos;s drawn
                </legend>
                <div className="flex flex-wrap gap-x-8">
                    <Toggle label="Tones" checked={tones} onChange={setTones} />
                    <Toggle
                        label="Color"
                        checked={inColor}
                        onChange={setInColor}
                    />
                </div>
                {inColor ? (
                    <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-3">
                        <Slider
                            label="Base color"
                            value={hue}
                            max={359}
                            valueText={`${hue}°`}
                            style={
                                {
                                    background: WHEEL,
                                    '--thumb': colorOf(hue),
                                } as CSSProperties
                            }
                            onChange={setHue}
                        />
                        <Slider
                            label="Glow"
                            value={glow}
                            max={100}
                            valueText={`${glow}%`}
                            onChange={setGlow}
                        />
                        <Slider
                            label="Pearl"
                            value={pearl}
                            max={100}
                            valueText={`${pearl}%`}
                            onChange={setPearl}
                        />
                    </div>
                ) : null}
            </fieldset>

            {empty ? null : (
                <div>
                    <p className="m-0 font-mono text-[0.72rem] uppercase tracking-[0.12em] text-muted-foreground">
                        The same, set in the font
                    </p>
                    {/* The text is the spelling above; the font draws it as the script. */}
                    <p
                        aria-hidden="true"
                        className={`${typeClassName} ${s.type} m-0 mt-2 break-words text-5xl leading-normal`}
                    >
                        {spelling}
                    </p>
                </div>
            )}
        </div>
    );
}
