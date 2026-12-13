'use client';

import React, { useRef, useState } from 'react';
import Stars from '@/components/Stars';
import { ItemStatus } from '@/lib/types';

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
          required?: boolean;
      }
    | { type: 'status' }
    | { type: 'rating' }
    | {
          /** Free-text names entered one at a time, e.g. a book's authors. */
          type: 'tags';
          name: string;
          label: string;
          hint?: string;
      };

export type FormValue = string | number | null | string[];
export type FormValues = Record<string, FormValue>;

const STATUS_LABELS: Record<ItemStatus, string> = {
    [ItemStatus.NOT_STARTED]: 'Not Started',
    [ItemStatus.IN_PROGRESS]: 'In Progress',
    [ItemStatus.COMPLETED]: 'Completed',
};

const fieldName = (f: FieldSpec) =>
    f.type === 'status' || f.type === 'rating' ? f.type : f.name;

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
        } else if (f.type === 'tags') {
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
 * Tags are left for the kind to resolve.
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
        if (f.type === 'rating') {
            if (v !== null || mode === 'edit') body.rating = v;
        } else if (f.type === 'status') {
            body.status = v;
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
    /** Throws to keep the dialog open with an error. */
    onSubmit: (values: FormValues) => Promise<void>;
    onCancel: () => void;
};

const segmentClass = (selected: boolean, first: boolean, width: string) =>
    [
        `${width} text-sm font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-fjord-600)] focus-visible:z-10`,
        first
            ? ''
            : 'border-l border-[var(--color-norwegian-300)] dark:border-[var(--color-norwegian-600)]',
        selected
            ? 'bg-[var(--btn-accent)] text-white'
            : 'bg-transparent text-[var(--color-norwegian-700)] dark:text-[var(--tw-prose-invert-body)] hover:bg-[var(--color-norwegian-100)] dark:hover:bg-white/10',
    ].join(' ');

const groupClass =
    'flex rounded-md overflow-hidden border border-[var(--color-norwegian-300)] dark:border-[var(--color-norwegian-600)]';

const hintClass =
    'mt-1 text-xs text-[var(--color-norwegian-500)] dark:text-[var(--color-norwegian-400)]';

export default function CatalogForm({
    noun,
    fields,
    mode,
    initial,
    onSubmit,
    onCancel,
}: Props) {
    const [values, setValues] = useState<FormValues>(initial);
    // What is typed into each tags input but not yet added as a tag.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const tagInputs = useRef<Record<string, HTMLInputElement | null>>({});
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const idPrefix = noun.toLowerCase();
    const title = mode === 'create' ? `New ${noun}` : `Edit ${noun}`;
    const set = (name: string, v: FormValue) =>
        setValues((prev) => ({ ...prev, [name]: v }));
    const tagsOf = (name: string) => (values[name] as string[]) ?? [];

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
            setError(`${missing.label} is required.`);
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
                                {o}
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

        if (f.type === 'rating') {
            const rating = values.rating as number | null;
            return (
                <div key="rating">
                    <p className="block text-sm font-medium mb-1">My Rating</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <div
                            className={groupClass}
                            role="group"
                            aria-label={`${noun} rating`}
                        >
                            {Array.from({ length: 10 }, (_, i) => i + 1).map(
                                (n, i) => (
                                    <button
                                        key={n}
                                        type="button"
                                        aria-label={`Rate ${n} out of 10`}
                                        aria-pressed={rating === n}
                                        onClick={() =>
                                            set(
                                                'rating',
                                                rating === n ? null : n,
                                            )
                                        }
                                        className={segmentClass(
                                            rating === n,
                                            i === 0,
                                            'w-8 py-2',
                                        )}
                                    >
                                        {n}
                                    </button>
                                ),
                            )}
                        </div>
                        {rating !== null && (
                            <>
                                <Stars value={rating} />
                                <button
                                    type="button"
                                    className="text-xs text-[var(--color-norwegian-500)] dark:text-[var(--color-norwegian-400)] hover:text-red-500 cursor-pointer"
                                    onClick={() => set('rating', null)}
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
                                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-[var(--btn-accent)]/15 text-[var(--color-norwegian-700)] dark:text-[var(--tw-prose-invert-body)] border border-[var(--btn-accent)]/30"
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
            <div className="bg-[var(--background)] rounded-lg shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto">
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
