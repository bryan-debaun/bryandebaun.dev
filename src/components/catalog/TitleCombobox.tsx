'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Suggestion } from '@/lib/catalog/lookup';

/**
 * A title field that suggests matches from an open catalog while you type
 * (#213): the WAI-ARIA combobox pattern with a listbox popup. Typing and
 * saving without picking works exactly like a plain text field; a catalog
 * that is down only says so, quietly.
 *
 * Suggestions are asked for 300 ms after typing stops, from 2 characters.
 * A newer request cancels an older one.
 */
type Props = {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    /** A suggestion was chosen (click, or Enter on the highlighted one). */
    onPick: (suggestion: Suggestion) => void;
    suggest: (query: string, signal: AbortSignal) => Promise<Suggestion[]>;
    required?: boolean;
    autoFocus?: boolean;
    /** Shown under the field: the catalog's credit. */
    hint?: React.ReactNode;
};

export const SUGGEST_DELAY_MS = 300;

/** "Heat (1995), Michael Mann": read as one, not run together. */
const optionLabel = (s: Suggestion) =>
    [s.year ? `${s.title} (${s.year})` : s.title, s.credit]
        .filter(Boolean)
        .join(', ');
export const MIN_QUERY = 2;

type State =
    | { phase: 'idle' }
    | { phase: 'loading' }
    | { phase: 'ready'; items: Suggestion[] }
    | { phase: 'unavailable' };

export default function TitleCombobox({
    id,
    label,
    value,
    onChange,
    onPick,
    suggest,
    required,
    autoFocus,
    hint,
}: Props) {
    const listId = useId();
    const statusId = useId();
    const [state, setState] = useState<State>({ phase: 'idle' });
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    // Set when the value changes because of typing, so a pick or an outside
    // change (filling the form) doesn't search again.
    const typed = useRef(false);

    useEffect(() => {
        if (!typed.current) return;
        const query = value.trim();
        // Too short to search: the change handler has already closed the list.
        if (query.length < MIN_QUERY) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            setState({ phase: 'loading' });
            suggest(query, controller.signal).then(
                (items) => {
                    if (controller.signal.aborted) return;
                    setState({ phase: 'ready', items });
                    setActive(-1);
                    setOpen(true);
                },
                () => {
                    if (controller.signal.aborted) return;
                    setState({ phase: 'unavailable' });
                    setOpen(false);
                },
            );
        }, SUGGEST_DELAY_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [value, suggest]);

    const items = state.phase === 'ready' ? state.items : [];
    const expanded = open && items.length > 0;
    const optionId = (i: number) => `${listId}-option-${i}`;

    function pick(s: Suggestion) {
        typed.current = false;
        setOpen(false);
        setActive(-1);
        onPick(s);
    }

    function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'ArrowDown') {
            if (!items.length) return;
            e.preventDefault();
            setOpen(true);
            setActive((i) => (i + 1) % items.length);
        } else if (e.key === 'ArrowUp') {
            if (!items.length) return;
            e.preventDefault();
            setOpen(true);
            setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
        } else if (e.key === 'Enter') {
            // Without a highlighted suggestion, Enter submits the form as usual.
            if (expanded && active >= 0) {
                e.preventDefault();
                pick(items[active]);
            }
        } else if (e.key === 'Escape') {
            if (expanded) {
                // Close the list, not the dialog around the form.
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                setActive(-1);
            }
        }
    }

    const announcement =
        state.phase === 'unavailable'
            ? 'Suggestions unavailable'
            : state.phase === 'ready' && open
              ? items.length === 0
                  ? 'No suggestions'
                  : `${items.length} suggestion${items.length === 1 ? '' : 's'}, use the arrow keys to choose`
              : '';

    return (
        <div className="relative">
            <label htmlFor={id} className="block text-sm font-medium">
                {label}
                {required ? (
                    <>
                        {' '}
                        <span className="text-red-500" aria-hidden="true">
                            *
                        </span>
                    </>
                ) : null}
            </label>
            <input
                id={id}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={expanded}
                aria-controls={listId}
                aria-activedescendant={
                    expanded && active >= 0 ? optionId(active) : undefined
                }
                aria-describedby={statusId}
                autoComplete="off"
                className="mt-1 w-full form-input"
                value={value}
                required={required}
                autoFocus={autoFocus}
                onChange={(e) => {
                    typed.current = true;
                    if (e.target.value.trim().length < MIN_QUERY) {
                        setState({ phase: 'idle' });
                        setOpen(false);
                    }
                    onChange(e.target.value);
                }}
                onKeyDown={onKeyDown}
                onBlur={() => setOpen(false)}
            />
            <ul
                id={listId}
                role="listbox"
                aria-label={`${label} suggestions`}
                hidden={!expanded}
                className="absolute z-10 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg"
            >
                {items.map((s, i) => (
                    <li
                        key={`${s.source.name}-${s.lookupId}`}
                        id={optionId(i)}
                        role="option"
                        aria-selected={i === active}
                        aria-label={optionLabel(s)}
                        // Before blur, so the click still lands.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(s)}
                        onMouseEnter={() => setActive(i)}
                        className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${
                            i === active ? 'bg-accent-subtle' : ''
                        }`}
                    >
                        {s.imageUrl ? (
                            // Catalog thumbnails from several hosts, some of
                            // them missing: a plain img that hides on error.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={s.imageUrl}
                                alt=""
                                width={32}
                                height={48}
                                loading="lazy"
                                className="h-12 w-8 shrink-0 rounded-sm bg-muted object-cover"
                                onError={(e) => {
                                    e.currentTarget.style.visibility = 'hidden';
                                }}
                            />
                        ) : (
                            <span
                                aria-hidden="true"
                                className="h-12 w-8 shrink-0 rounded-sm bg-muted"
                            />
                        )}
                        <span className="min-w-0">
                            <span className="block truncate font-medium">
                                {s.title}
                                {s.year ? (
                                    <span className="font-normal text-muted-foreground">
                                        {' '}
                                        ({s.year})
                                    </span>
                                ) : null}
                            </span>
                            {s.credit ? (
                                <span className="block truncate text-xs text-muted-foreground">
                                    {s.credit}
                                </span>
                            ) : null}
                        </span>
                    </li>
                ))}
            </ul>
            <p
                id={statusId}
                role="status"
                className={
                    state.phase === 'unavailable'
                        ? 'mt-1 text-xs text-muted-foreground'
                        : 'sr-only'
                }
            >
                {announcement}
            </p>
            {hint ? (
                <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            ) : null}
        </div>
    );
}
