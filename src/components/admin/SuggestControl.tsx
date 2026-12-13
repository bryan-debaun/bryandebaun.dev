'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import {
    MAX_INSTRUCTION_CHARS,
    applySuggestion,
    type SuggestionTarget,
    type ProseAction,
    type ProseField,
} from '@/lib/ai/prose';
import { SuggestionError, streamSuggestion } from '@/lib/ai/suggest-client';

/**
 * The writing assistant beside one admin prose field (#188).
 *
 * Ask for a change (tighten, proofread, or a free-text instruction), watch
 * the suggestion stream in, then Accept or Discard it. Nothing in the field
 * changes until Accept. With a `textareaRef`, a selection in the textarea
 * limits the change to that passage.
 */
interface Props {
    field: ProseField;
    /** The field's visible label, e.g. "Summary". */
    label: string;
    value: string;
    onAccept: (next: string) => void;
    /** Read-only background sent with the request, e.g. the article title. */
    context?: string;
    textareaRef?: RefObject<HTMLTextAreaElement | null>;
}

type Phase = 'idle' | 'streaming' | 'ready';

interface LastRequest {
    action: ProseAction;
    instruction?: string;
}

const smallButton = 'btn btn--outline min-h-0 px-3 py-1 text-xs';

export default function SuggestControl({
    field,
    label,
    value,
    onAccept,
    context,
    textareaRef,
}: Props) {
    const panelId = useId();
    const [open, setOpen] = useState(false);
    const [phase, setPhase] = useState<Phase>('idle');
    const [suggestion, setSuggestion] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [instruction, setInstruction] = useState('');
    const [target, setTarget] = useState<SuggestionTarget | null>(null);
    const [last, setLast] = useState<LastRequest | null>(null);
    const controllerRef = useRef<AbortController | null>(null);

    useEffect(() => () => controllerRef.current?.abort(), []);

    const busy = phase === 'streaming';
    const isEmpty = value.trim() === '';
    const partial =
        target !== null && target.end - target.start < target.original.length;

    /** The textarea's selection if there is one, else the whole field. */
    function currentTarget(): SuggestionTarget {
        const el = textareaRef?.current;
        if (el && el.value === value && el.selectionStart !== el.selectionEnd) {
            return {
                original: value,
                start: el.selectionStart,
                end: el.selectionEnd,
            };
        }
        return { original: value, start: 0, end: value.length };
    }

    async function run(action: ProseAction, instructionText?: string) {
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;

        const t = currentTarget();
        setTarget(t);
        setLast({ action, instruction: instructionText });
        setSuggestion('');
        setError(null);
        setNotice(null);
        setPhase('streaming');

        try {
            const { stopReason } = await streamSuggestion(
                {
                    field,
                    action,
                    text: t.original.slice(t.start, t.end),
                    partial: t.end - t.start < t.original.length,
                    instruction: instructionText,
                    context,
                },
                (chunk) => setSuggestion((s) => s + chunk),
                controller.signal,
            );
            if (stopReason === 'max_tokens') {
                setNotice('The suggestion was cut off before it finished.');
            }
            setPhase('ready');
        } catch (e) {
            if (controller.signal.aborted) return;
            setSuggestion('');
            setError(
                e instanceof SuggestionError
                    ? e.message
                    : 'Could not reach the assistant.',
            );
            setPhase('idle');
        }
    }

    function reset() {
        controllerRef.current?.abort();
        setPhase('idle');
        setSuggestion('');
        setNotice(null);
        setTarget(null);
    }

    function accept() {
        if (!target) return;
        if (value !== target.original) {
            setError(
                'The field changed while the assistant was working. Ask again.',
            );
            return;
        }
        onAccept(applySuggestion(target, suggestion));
        reset();
        setError(null);
        setInstruction('');
    }

    function askWithInstruction() {
        const text = instruction.trim();
        if (text && !busy) void run('custom', text);
    }

    return (
        <div className="mt-1">
            <button
                type="button"
                className={smallButton}
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={`Suggest: ${label}`}
                onClick={() => {
                    if (open) reset();
                    setOpen(!open);
                }}
            >
                {open ? 'Close suggestions' : 'Suggest'}
            </button>

            {open ? (
                <div
                    id={panelId}
                    role="group"
                    aria-label={`Writing assistant for ${label}`}
                    className="mt-2 space-y-2 rounded border border-[var(--btn-accent)]/30 p-3 text-sm"
                >
                    {textareaRef ? (
                        <p className="text-xs text-[var(--color-norwegian-500)] dark:text-[var(--color-norwegian-400)]">
                            Select a passage first to work on just that part.
                        </p>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            className={smallButton}
                            disabled={busy || isEmpty}
                            onClick={() => void run('tighten')}
                        >
                            Tighten
                        </button>
                        <button
                            type="button"
                            className={smallButton}
                            disabled={busy || isEmpty}
                            onClick={() => void run('proofread')}
                        >
                            Proofread
                        </button>
                    </div>

                    <div className="flex gap-2">
                        <label
                            htmlFor={`${panelId}-instruction`}
                            className="sr-only"
                        >
                            Instruction for {label}
                        </label>
                        <input
                            id={`${panelId}-instruction`}
                            type="text"
                            className="w-full form-input"
                            placeholder={
                                isEmpty
                                    ? 'Say what to write'
                                    : 'Or say what to change'
                            }
                            maxLength={MAX_INSTRUCTION_CHARS}
                            value={instruction}
                            onChange={(e) => setInstruction(e.target.value)}
                            onKeyDown={(e) => {
                                // The editors are forms; Enter must not submit them.
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    askWithInstruction();
                                }
                            }}
                        />
                        <button
                            type="button"
                            className={smallButton}
                            disabled={busy || instruction.trim() === ''}
                            onClick={askWithInstruction}
                        >
                            Ask
                        </button>
                    </div>

                    <p role="status" className="sr-only">
                        {phase === 'streaming'
                            ? 'Writing a suggestion'
                            : phase === 'ready'
                              ? 'Suggestion ready'
                              : ''}
                    </p>

                    {phase !== 'idle' ? (
                        <div>
                            <p className="text-xs font-medium">
                                {busy ? 'Writing…' : 'Suggestion'}
                                {partial ? ' for your selection' : ''}
                            </p>
                            <div
                                data-testid="suggestion"
                                className="mt-1 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-[var(--btn-accent)]/5 p-2"
                            >
                                {suggestion}
                            </div>
                        </div>
                    ) : null}

                    {notice ? <p className="text-xs">{notice}</p> : null}
                    {error ? (
                        <p className="text-xs text-red-600" role="alert">
                            {error}
                        </p>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                        {busy ? (
                            <button
                                type="button"
                                className={smallButton}
                                onClick={reset}
                            >
                                Stop
                            </button>
                        ) : null}
                        {phase === 'ready' ? (
                            <>
                                <button
                                    type="button"
                                    className="btn min-h-0 px-3 py-1 text-xs"
                                    disabled={suggestion.trim() === ''}
                                    onClick={accept}
                                >
                                    Accept
                                </button>
                                <button
                                    type="button"
                                    className={smallButton}
                                    onClick={reset}
                                >
                                    Discard
                                </button>
                                {last ? (
                                    <button
                                        type="button"
                                        className={smallButton}
                                        onClick={() =>
                                            void run(
                                                last.action,
                                                last.instruction,
                                            )
                                        }
                                    >
                                        Try again
                                    </button>
                                ) : null}
                            </>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
