/**
 * Prose suggestions (#188): the request the admin editors send to
 * `POST /api/admin/ai/suggest`, and its validation. Shared by the browser
 * and the route; the prompt itself lives server-side in `prose-prompt.ts`.
 */

/** The admin prose fields that can ask for a suggestion. */
export const PROSE_FIELDS = [
    'article-body',
    'article-summary',
    'resume-summary',
    'resume-work-summary',
    'resume-highlights',
    'resume-project-description',
] as const;
export type ProseField = (typeof PROSE_FIELDS)[number];

/**
 * - `tighten`: cut filler, keep the meaning.
 * - `proofread`: spelling, grammar and punctuation only.
 * - `custom`: follow `instruction`. With empty `text`, this drafts the field.
 */
export const PROSE_ACTIONS = ['tighten', 'proofread', 'custom'] as const;
export type ProseAction = (typeof PROSE_ACTIONS)[number];

export interface SuggestRequest {
    field: ProseField;
    action: ProseAction;
    /** The text to work on: the whole field, or the selected part of it. */
    text: string;
    /** True when `text` is a selected passage, not the whole field. */
    partial?: boolean;
    /** Required for `custom`. */
    instruction?: string;
    /** Read-only background, e.g. the article title. Never private data. */
    context?: string;
}

export const MAX_TEXT_CHARS = 60_000;
export const MAX_CONTEXT_CHARS = 60_000;
export const MAX_INSTRUCTION_CHARS = 1_000;

const isOneOf = <T extends string>(
    values: readonly T[],
    value: unknown,
): value is T => typeof value === 'string' && values.some((v) => v === value);

const optionalString = (value: unknown): value is string | undefined =>
    value === undefined || typeof value === 'string';

/** Validate an untrusted body. On failure, `error` is shown to the admin. */
export function parseSuggestRequest(
    body: unknown,
): { ok: true; value: SuggestRequest } | { ok: false; error: string } {
    if (typeof body !== 'object' || body === null) {
        return { ok: false, error: 'Invalid request body.' };
    }
    const { field, action, text, partial, instruction, context } =
        body as Record<string, unknown>;

    if (!isOneOf(PROSE_FIELDS, field)) {
        return { ok: false, error: 'Unknown field.' };
    }
    if (!isOneOf(PROSE_ACTIONS, action)) {
        return { ok: false, error: 'Unknown action.' };
    }
    if (typeof text !== 'string') {
        return { ok: false, error: 'Text is required.' };
    }
    if (
        !optionalString(instruction) ||
        !optionalString(context) ||
        (partial !== undefined && typeof partial !== 'boolean')
    ) {
        return { ok: false, error: 'Invalid request body.' };
    }
    if (text.length > MAX_TEXT_CHARS) {
        return { ok: false, error: 'The text is too long to send.' };
    }
    if ((context?.length ?? 0) > MAX_CONTEXT_CHARS) {
        return { ok: false, error: 'The context is too long to send.' };
    }
    if ((instruction?.length ?? 0) > MAX_INSTRUCTION_CHARS) {
        return { ok: false, error: 'The instruction is too long.' };
    }
    const trimmedInstruction = instruction?.trim() ?? '';
    if (action === 'custom' && trimmedInstruction === '') {
        return { ok: false, error: 'Say what you want changed.' };
    }
    if (action !== 'custom' && text.trim() === '') {
        return { ok: false, error: 'There is no text to work on yet.' };
    }

    return {
        ok: true,
        value: {
            field,
            action,
            text,
            partial: partial === true,
            instruction: trimmedInstruction || undefined,
            context: context?.trim() || undefined,
        },
    };
}

/** What a suggestion replaces: `original.slice(start, end)`. */
export interface SuggestionTarget {
    original: string;
    start: number;
    end: number;
}

/** Splice `suggestion` into the target, keeping the whitespace around the replaced part. */
export function applySuggestion(
    target: SuggestionTarget,
    suggestion: string,
): string {
    const selected = target.original.slice(target.start, target.end);
    const blank = selected.trim() === '';
    const lead = blank
        ? selected
        : selected.slice(0, selected.length - selected.trimStart().length);
    const trail = blank ? '' : selected.slice(selected.trimEnd().length);
    return (
        target.original.slice(0, target.start) +
        lead +
        suggestion.trim() +
        trail +
        target.original.slice(target.end)
    );
}
