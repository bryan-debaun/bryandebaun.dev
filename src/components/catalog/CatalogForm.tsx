'use client';

import React, { useRef, useState } from 'react';
import Stars from '@/components/Stars';
import { ItemStatus } from '@/lib/types';
import {
    fillEmpty,
    LookupError,
    type Suggestion,
    type TitleLookup,
} from '@/lib/catalog/lookup';
import TitleCombobox from './TitleCombobox';

/**
 * The create/edit dialog every catalog kind shares (#170). A kind lists its
 * fields; this renders them, keeps their values, and hands the values back on
 * submit. Turning values into a request body is the kind's job (see
 * {@link toRequestBody}), since only the kind knows its request types.
 */

export type FieldSpec =
    | {
          type: 'text' | 'textarea' | 'date' | 'url';
          name: string;
          label: string;
          required?: boolean;
      }
    | {
          /** One of a fixed set of values the server accepts. */
          type: 'choice';
          name: string;
          label: string;
          options: readonly string[];
          /** How each option reads, when not as sent: `EP` for `EP`, `Album` for `ALBUM`. */
          labels?: Readonly<Record<string, string>>;
          /** Any number of the options, kept and sent as a list (a game's platforms). */
          multiple?: boolean;
          required?: boolean;
      }
    | { type: 'status' }
    | { type: 'rating' }
    | {
          /** The entry's series and its place in it (#195). */
          type: 'series';
      }
    | {
          /** Free-text names entered one at a time, e.g. a book's authors. */
          type: 'tags';
          name: string;
          label: string;
          hint?: string;
      };

/** A series an entry can be placed in. */
export type SeriesOption = { id: number; title: string };

export type FormValue = string | number | null | string[];
export type FormValues = Record<string, FormValue>;

const STATUS_LABELS: Record<ItemStatus, string> = {
    [ItemStatus.NOT_STARTED]: 'Not Started',
    [ItemStatus.IN_PROGRESS]: 'In Progress',
    [ItemStatus.COMPLETED]: 'Completed',
};

const fieldName = (f: FieldSpec) =>
    f.type === 'status' || f.type === 'rating'
        ? f.type
        : f.type === 'series'
          ? 'seriesId'
          : f.name;

/** A whole number from 1, or null for anything else. */
const position = (v: FormValue) => {
    const n = typeof v === 'string' && v.trim() ? Number(v) : Number.NaN;
    return Number.isInteger(n) && n >= 1 ? n : null;
};

const normalise = (s: string) => s.trim().toLowerCase();

/** Form values for `item`, or the blank form when there is none. */
export function initialValues(fields: FieldSpec[], item?: object): FormValues {
    const values: FormValues = {};
    for (const f of fields) {
        const name = fieldName(f);
        const v = (item as Record<string, unknown> | undefined)?.[name];
        if (f.type === 'status') {
            values.status = typeof v === 'string' ? v : ItemStatus.NOT_STARTED;
        } else if (f.type === 'rating') {
            values.rating = typeof v === 'number' ? v : null;
        } else if (f.type === 'series') {
            const at = (item as Record<string, unknown> | undefined)
                ?.seriesPosition;
            values.seriesId = typeof v === 'number' ? v : null;
            values.seriesPosition = typeof at === 'number' ? String(at) : '';
        } else if (f.type === 'tags' || (f.type === 'choice' && f.multiple)) {
            values[name] = Array.isArray(v) ? v.map(String) : [];
        } else if (f.type === 'date') {
            values[name] = typeof v === 'string' ? v.slice(0, 10) : '';
        } else {
            values[name] = typeof v === 'string' ? v : '';
        }
    }
    return values;
}

/**
 * A request body from form values. Blank text fields are left out, so an
 * edit never blanks a field by accident. The rating is left out of a create
 * when unset; on an edit an unset rating is sent as `null`, which clears it.
 * The series works the same way: on an edit, no series (or no position)
 * clears it. Tags are left for the kind to resolve.
 */
export function toRequestBody(
    fields: FieldSpec[],
    values: FormValues,
    mode: 'create' | 'edit',
): Record<string, unknown> {
    const body: Record<string, unknown> = {};
    for (const f of fields) {
        if (f.type === 'tags') continue;
        const name = fieldName(f);
        const v = values[name];
        if (f.type === 'series') {
            const id = typeof v === 'number' ? v : null;
            const at = id === null ? null : position(values.seriesPosition);
            if (id !== null || mode === 'edit') body.seriesId = id;
            if (at !== null || mode === 'edit') body.seriesPosition = at;
        } else if (f.type === 'rating') {
            if (v !== null || mode === 'edit') body.rating = v;
        } else if (f.type === 'status') {
            body.status = v;
        } else if (Array.isArray(v)) {
            // A multiple choice, in the options' order; none is left out.
            if (v.length > 0) body[name] = v;
        } else if (typeof v === 'string' && v.trim()) {
            body[name] = v.trim();
        }
    }
    return body;
}

type Props = {
    /** Singular, capitalised: "Book". */
    noun: string;
    fields: FieldSpec[];
    mode: 'create' | 'edit';
    initial: FormValues;
    /** The series a `series` field offers: this kind's. */
    series?: SeriesOption[];
    /** Throws to keep the dialog open with an error. */
    onSubmit: (values: FormValues) => Promise<void>;
    onCancel: () => void;
    /**
     * Suggestions and lookups from the kind's catalog (#213, #204): the title
     * suggests matches when creating, and `byField` gets a "Look up" button.
     */
    lookup?: TitleLookup;
};

/** What the last lookup did, shown under the field that asked for it. */
type LookupNote = { field: string; text: string; error?: boolean };

const segmentClass = (selected: boolean, first: boolean, width: string) =>
    [
        `${width} text-sm font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:z-10`,
        first ? '' : 'border-l border-border',
        selected
            ? 'bg-primary text-primary-foreground'
            : 'bg-transparent text-foreground hover:bg-accent-subtle',
    ].join(' ');

const groupClass = 'flex rounded-md overflow-hidden border border-border';

const hintClass = 'mt-1 text-xs text-muted-foreground';

/** A 1–10 rating, picked from a row of buttons; picking the current one clears it. */
export function RatingPicker({
    noun,
    value,
    onChange,
}: {
    noun: string;
    value: number | null;
    onChange: (value: number | null) => void;
}) {
    return (
        <div>
            <p className="block text-sm font-medium mb-1">My Rating</p>
            <div className="flex flex-wrap items-center gap-2">
                <div
                    className={groupClass}
                    role="group"
                    aria-label={`${noun} rating`}
                >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n, i) => (
                        <button
                            key={n}
                            type="button"
                            aria-label={`Rate ${n} out of 10`}
                            aria-pressed={value === n}
                            onClick={() => onChange(value === n ? null : n)}
                            className={segmentClass(
                                value === n,
                                i === 0,
                                'w-8 py-2',
                            )}
                        >
                            {n}
                        </button>
                    ))}
                </div>
                {value !== null && (
                    <>
                        <Stars value={value} />
                        <button
                            type="button"
                            className="text-xs text-muted-foreground hover:text-red-500 cursor-pointer"
                            onClick={() => onChange(null)}
                            aria-label="Clear rating"
                        >
                            Clear
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}

export default function CatalogForm({
    noun,
    fields,
    mode,
    initial,
    series = [],
    onSubmit,
    onCancel,
    lookup,
}: Props) {
    const [values, setValues] = useState<FormValues>(initial);
    // What is typed into each tags input but not yet added as a tag.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const tagInputs = useRef<Record<string, HTMLInputElement | null>>({});
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<LookupNote | null>(null);
    const [lookingUp, setLookingUp] = useState(false);

    const idPrefix = noun.toLowerCase();
    const title = mode === 'create' ? `New ${noun}` : `Edit ${noun}`;
    const set = (name: string, v: FormValue) =>
        setValues((prev) => ({ ...prev, [name]: v }));
    const tagsOf = (name: string) => (values[name] as string[]) ?? [];

    /**
     * Look `id` up and fill the fields still empty; nothing typed is
     * overwritten. `field` is where the result is reported.
     */
    async function fillFrom(field: string, id: string, notFound: string) {
        if (!lookup) return;
        setLookingUp(true);
        setNote({ field, text: `Looking up in ${lookup.sourceName}…` });
        try {
            const found = await lookup.lookup(id);
            setValues((prev) => fillEmpty(prev, found));
            setNote({
                field,
                text: `Filled the empty fields from ${lookup.sourceName}. Check them before saving.`,
            });
        } catch (e) {
            setNote({
                field,
                error: true,
                text:
                    e instanceof LookupError && e.status === 404
                        ? notFound
                        : `${lookup.sourceName} is unavailable right now; fill the form by hand.`,
            });
        } finally {
            setLookingUp(false);
        }
    }

    function pickSuggestion(s: Suggestion) {
        // The pick is the title; the rest only fills what's empty.
        set('title', s.title);
        void fillFrom(
            'title',
            s.lookupId,
            `${lookup?.sourceName} has no details for that title.`,
        );
    }

    function lookUpField(name: string) {
        const by = lookup?.byField;
        if (!by) return;
        const value = String(values[name] ?? '').trim();
        const invalid = by.invalid(value);
        if (invalid) {
            setNote({ field: name, text: invalid, error: true });
            return;
        }
        void fillFrom(name, value, by.notFound);
    }

    const noteFor = (name: string) =>
        note?.field === name ? (
            <p
                role="status"
                className={`mt-1 text-xs ${note.error ? 'text-red-600' : 'text-muted-foreground'}`}
            >
                {note.text}
            </p>
        ) : null;

    function withTag(tags: string[], raw: string): string[] {
        const name = raw.trim();
        if (!name || tags.some((t) => normalise(t) === normalise(name))) {
            return tags;
        }
        return [...tags, name];
    }

    function commitDraft(name: string) {
        set(name, withTag(tagsOf(name), drafts[name] ?? ''));
        setDrafts((prev) => ({ ...prev, [name]: '' }));
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const missing = fields.find(
            (f) =>
                'required' in f &&
                f.required &&
                !String(values[f.name] ?? '').trim(),
        );
        if (missing && 'label' in missing) {
            setError(
                missing.type === 'choice' && missing.multiple
                    ? `${missing.label}: choose at least one.`
                    : `${missing.label} is required.`,
            );
            return;
        }
        const placed = fields.some((f) => f.type === 'series');
        const at = String(values.seriesPosition ?? '').trim();
        if (placed && values.seriesId !== null && at && !position(at)) {
            setError('Position must be a whole number from 1.');
            return;
        }
        // A name still in a tags input counts, as if Enter had been pressed.
        const submitted = { ...values };
        for (const f of fields) {
            if (f.type === 'tags') {
                submitted[f.name] = withTag(
                    tagsOf(f.name),
                    drafts[f.name] ?? '',
                );
            }
        }
        setError(null);
        setSaving(true);
        try {
            await onSubmit(submitted);
        } catch {
            setError(`Failed to save ${idPrefix}.`);
            setSaving(false);
        }
    }

    function renderField(f: FieldSpec, index: number) {
        if (f.type === 'choice' && f.multiple) {
            const chosen = Array.isArray(values[f.name])
                ? (values[f.name] as string[])
                : [];
            // Toggled in place, kept in the options' order.
            const toggle = (o: string) =>
                set(
                    f.name,
                    f.options.filter((x) =>
                        x === o ? !chosen.includes(o) : chosen.includes(x),
                    ),
                );
            return (
                <div key={f.name}>
                    <p className="block text-sm font-medium mb-1">
                        {f.label}
                        {f.required ? (
                            <>
                                {' '}
                                <span
                                    className="text-red-500"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </>
                        ) : null}
                    </p>
                    <div
                        className={groupClass}
                        role="group"
                        aria-label={`${noun} ${f.label.toLowerCase()}`}
                    >
                        {f.options.map((o, i) => (
                            <button
                                key={o}
                                type="button"
                                aria-pressed={chosen.includes(o)}
                                onClick={() => toggle(o)}
                                className={segmentClass(
                                    chosen.includes(o),
                                    i === 0,
                                    'flex-1 px-3 py-2',
                                )}
                            >
                                {f.labels?.[o] ?? o}
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        if (f.type === 'choice') {
            return (
                <div key={f.name}>
                    <p className="block text-sm font-medium mb-1">
                        {f.label}
                        {f.required ? (
                            <>
                                {' '}
                                <span
                                    className="text-red-500"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </>
                        ) : null}
                    </p>
                    <div
                        className={groupClass}
                        role="radiogroup"
                        aria-label={`${noun} ${f.label.toLowerCase()}`}
                    >
                        {f.options.map((o, i) => (
                            <button
                                key={o}
                                type="button"
                                role="radio"
                                aria-checked={values[f.name] === o}
                                onClick={() => set(f.name, o)}
                                className={segmentClass(
                                    values[f.name] === o,
                                    i === 0,
                                    'flex-1 px-3 py-2',
                                )}
                            >
                                {f.labels?.[o] ?? o}
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        if (f.type === 'status') {
            return (
                <div key="status">
                    <p className="block text-sm font-medium mb-1">Status</p>
                    {/* Segmented buttons avoid native select dark-mode issues */}
                    <div
                        className={groupClass}
                        role="group"
                        aria-label={`${noun} status`}
                    >
                        {Object.values(ItemStatus).map((s, i) => (
                            <button
                                key={s}
                                type="button"
                                role="radio"
                                aria-checked={values.status === s}
                                onClick={() => set('status', s)}
                                className={segmentClass(
                                    values.status === s,
                                    i === 0,
                                    'flex-1 px-3 py-2',
                                )}
                            >
                                {STATUS_LABELS[s]}
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        if (f.type === 'series') {
            const seriesId = values.seriesId as number | null;
            return (
                <div key="series" className="flex gap-3">
                    <div className="flex-1">
                        <label
                            htmlFor={`${idPrefix}-series`}
                            className="block text-sm font-medium"
                        >
                            Series
                        </label>
                        <select
                            id={`${idPrefix}-series`}
                            className="mt-1 w-full form-input"
                            value={seriesId === null ? '' : String(seriesId)}
                            onChange={(e) =>
                                set(
                                    'seriesId',
                                    e.target.value
                                        ? Number(e.target.value)
                                        : null,
                                )
                            }
                        >
                            <option value="">None</option>
                            {series.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.title}
                                </option>
                            ))}
                        </select>
                        {series.length === 0 ? (
                            <p className={hintClass}>
                                No series yet: add one on the Series tab.
                            </p>
                        ) : null}
                    </div>
                    {seriesId !== null ? (
                        <div className="w-28">
                            <label
                                htmlFor={`${idPrefix}-series-position`}
                                className="block text-sm font-medium"
                            >
                                Position
                            </label>
                            <input
                                id={`${idPrefix}-series-position`}
                                type="number"
                                min={1}
                                step={1}
                                inputMode="numeric"
                                className="mt-1 w-full form-input"
                                value={String(values.seriesPosition ?? '')}
                                onChange={(e) =>
                                    set('seriesPosition', e.target.value)
                                }
                            />
                        </div>
                    ) : null}
                </div>
            );
        }

        if (f.type === 'rating') {
            return (
                <RatingPicker
                    key="rating"
                    noun={noun}
                    value={values.rating as number | null}
                    onChange={(v) => set('rating', v)}
                />
            );
        }

        const id = `${idPrefix}-${f.name}`;

        if (f.type === 'tags') {
            const tags = tagsOf(f.name);
            const draft = drafts[f.name] ?? '';
            return (
                <div key={f.name}>
                    <label
                        htmlFor={id}
                        className="block text-sm font-medium mb-1"
                    >
                        {f.label}
                    </label>
                    {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-2">
                            {tags.map((tag, i) => (
                                <span
                                    key={`${tag}-${i}`}
                                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-accent-subtle text-accent border border-accent/30"
                                >
                                    {tag}
                                    <button
                                        type="button"
                                        aria-label={`Remove ${tag}`}
                                        className="leading-none hover:text-red-500 cursor-pointer"
                                        onClick={() =>
                                            set(
                                                f.name,
                                                tags.filter((_, j) => j !== i),
                                            )
                                        }
                                    >
                                        &times;
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                    <input
                        id={id}
                        ref={(el) => {
                            tagInputs.current[f.name] = el;
                        }}
                        type="text"
                        className="w-full form-input"
                        placeholder="Type a name and press Enter"
                        value={draft}
                        autoComplete="off"
                        onChange={(e) =>
                            setDrafts((prev) => ({
                                ...prev,
                                [f.name]: e.target.value,
                            }))
                        }
                        onBlur={() => commitDraft(f.name)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                commitDraft(f.name);
                                tagInputs.current[f.name]?.focus();
                            }
                            if (
                                e.key === 'Backspace' &&
                                draft === '' &&
                                tags.length > 0
                            ) {
                                set(f.name, tags.slice(0, -1));
                            }
                        }}
                    />
                    {f.hint ? <p className={hintClass}>{f.hint}</p> : null}
                </div>
            );
        }

        const value = String(values[f.name] ?? '');
        const onChange = (
            e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
        ) => set(f.name, e.target.value);

        if (
            f.type === 'text' &&
            f.name === 'title' &&
            lookup &&
            mode === 'create'
        ) {
            return (
                <div key={f.name}>
                    <TitleCombobox
                        id={id}
                        label={f.label}
                        value={value}
                        onChange={(v) => set(f.name, v)}
                        onPick={pickSuggestion}
                        suggest={lookup.suggest}
                        required={f.required}
                        autoFocus={index === 0}
                        hint={
                            <>
                                Suggestions from{' '}
                                <a
                                    href={lookup.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline"
                                >
                                    {lookup.sourceName}
                                </a>
                                .{lookup.notice ? ` ${lookup.notice}` : ''}
                            </>
                        }
                    />
                    {noteFor(f.name)}
                </div>
            );
        }

        if (f.type === 'text' && lookup?.byField?.name === f.name) {
            return (
                <div key={f.name}>
                    <label htmlFor={id} className="block text-sm font-medium">
                        {f.label}
                    </label>
                    <div className="mt-1 flex gap-2">
                        <input
                            id={id}
                            type="text"
                            className="w-full form-input"
                            value={value}
                            onChange={onChange}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    // Look up rather than submit the form.
                                    e.preventDefault();
                                    lookUpField(f.name);
                                }
                            }}
                        />
                        <button
                            type="button"
                            className="btn btn--outline shrink-0"
                            onClick={() => lookUpField(f.name)}
                            disabled={lookingUp || !value.trim()}
                        >
                            Look up
                        </button>
                    </div>
                    {noteFor(f.name)}
                </div>
            );
        }

        return (
            <div key={f.name}>
                <label htmlFor={id} className="block text-sm font-medium">
                    {f.label}
                    {f.required ? (
                        <>
                            {' '}
                            <span className="text-red-500" aria-hidden="true">
                                *
                            </span>
                        </>
                    ) : null}
                </label>
                {f.type === 'textarea' ? (
                    <textarea
                        id={id}
                        className="mt-1 w-full form-input"
                        rows={3}
                        value={value}
                        onChange={onChange}
                    />
                ) : (
                    <input
                        id={id}
                        type={f.type}
                        className="mt-1 w-full form-input"
                        value={value}
                        onChange={onChange}
                        required={f.required}
                        autoFocus={index === 0}
                    />
                )}
            </div>
        );
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
            role="dialog"
            aria-modal="true"
            aria-label={title}
        >
            <div className="bg-surface rounded-lg shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto">
                <h2 className="text-xl font-semibold mb-4">{title}</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    {fields.map(renderField)}

                    {error ? (
                        <div className="text-sm text-red-600" role="alert">
                            {error}
                        </div>
                    ) : null}

                    <div className="form-actions">
                        <button
                            type="submit"
                            className="btn btn--primary"
                            disabled={saving}
                        >
                            {saving
                                ? 'Saving...'
                                : mode === 'create'
                                  ? 'Create'
                                  : 'Save'}
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={onCancel}
                            disabled={saving}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
