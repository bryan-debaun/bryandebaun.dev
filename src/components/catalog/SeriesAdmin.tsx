'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type {
    BookWithAuthors,
    Movie,
    Series,
    VideoGame,
} from '@bryandebaun/mcp-client';
import Stars from '@/components/Stars';
import { RatingPicker } from './CatalogForm';
import { bookKind } from './books';
import { gameKind } from './games';
import { movieKind } from './movies';
import { seriesOrder, type LibraryEntry } from '@/lib/catalog/library';
import {
    applyPlan,
    placementPlan,
    reviewSeries,
    seriesClient,
    sharedPosition,
    type Slot,
} from '@/lib/catalog/series';
import { useCatalog } from '@/lib/catalog/useCatalog';

/**
 * The admin's series (#195): each kind's series as cards that show their
 * entries in order, and one dialog that edits a series whole: its details,
 * its rating and review, and which entries are in it, in what order.
 */

type Entry = LibraryEntry & { title: string; releasedAt?: string | null };

type Kind = {
    kind: Series['kind'];
    heading: string;
    /** Singular, lower case: "book". */
    noun: string;
    plural: string;
    /** The entries' admin route and query key: `books`. */
    path: string;
};

const KINDS: Kind[] = [
    {
        kind: 'book',
        heading: 'Book series',
        noun: 'book',
        plural: 'books',
        path: 'books',
    },
    {
        kind: 'movie',
        heading: 'Movie series',
        noun: 'movie',
        plural: 'movies',
        path: 'movies',
    },
    {
        kind: 'videogame',
        heading: 'Game series',
        noun: 'game',
        plural: 'games',
        path: 'games',
    },
];

const facts = {
    label: (e: Entry) => e.title,
    date: (e: Entry) =>
        (e as { publishedAt?: string | null }).publishedAt ?? e.releasedAt,
};

/** A series' entries, in series order. */
const membersOf = (series: Series, entries: Entry[]) =>
    seriesOrder(
        entries.filter((e) => e.seriesId === series.id),
        facts,
    );

type Draft = {
    title: string;
    description: string;
    rating: number | null;
    review: string;
    slots: Slot[];
};

type Dialog =
    | { mode: 'create'; kind: Kind }
    | { mode: 'edit'; kind: Kind; series: Series }
    | { mode: 'delete'; series: Series };

type Props = {
    series?: Series[];
    books?: BookWithAuthors[];
    movies?: Movie[];
    games?: VideoGame[];
};

export default function SeriesAdmin({ series, books, movies, games }: Props) {
    const qc = useQueryClient();
    const all = useCatalog('series', seriesClient, series);
    // The same queries the kinds' tabs use, so a change here shows there.
    const entries: Record<Series['kind'], Entry[]> = {
        book: useCatalog(bookKind.key, bookKind.client, books).items,
        movie: useCatalog(movieKind.key, movieKind.client, movies).items,
        videogame: useCatalog(gameKind.key, gameKind.client, games).items,
    };
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const close = () => setDialog(null);

    async function save(kind: Kind, target: Series | undefined, d: Draft) {
        const description = d.description.trim();
        let saved = target;
        try {
            if (!saved) {
                saved = await all.create({
                    kind: kind.kind,
                    title: d.title.trim(),
                    ...(description ? { description } : {}),
                });
                // From here a retry edits this series instead of making another.
                setDialog({ mode: 'edit', kind, series: saved });
            } else if (
                d.title.trim() !== saved.title ||
                description !== (saved.description ?? '')
            ) {
                await all.update(saved.id, {
                    title: d.title.trim(),
                    description: description || null,
                });
            }
            const review = d.review.trim();
            if (
                d.rating !== (target?.rating ?? null) ||
                review !== (target?.review ?? '')
            ) {
                await reviewSeries(saved.id, {
                    rating: d.rating,
                    body: review || null,
                });
            }
            await applyPlan(
                kind.path,
                placementPlan(saved.id, entries[kind.kind], d.slots),
            );
        } finally {
            // Whatever got written, show it: a retry then plans from there.
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['catalog', 'series'] }),
                qc.invalidateQueries({ queryKey: ['catalog', kind.path] }),
            ]);
        }
        close();
    }

    return (
        <div className="space-y-10">
            {all.removeError ? (
                <p className="text-sm text-red-600" role="alert">
                    Failed to delete series: {all.removeError.message}
                </p>
            ) : null}

            {KINDS.map((k) => {
                const list = all.items.filter((s) => s.kind === k.kind);
                const headingId = `series-${k.kind}`;
                return (
                    <section key={k.kind} aria-labelledby={headingId}>
                        <div className="mb-4 flex items-center justify-between gap-4">
                            <h2
                                id={headingId}
                                className="text-lg font-semibold"
                            >
                                {k.heading}
                            </h2>
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() =>
                                    setDialog({ mode: 'create', kind: k })
                                }
                            >
                                + New {k.noun} series
                            </button>
                        </div>
                        {list.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                No {k.noun} series yet.
                            </p>
                        ) : (
                            <ul className="grid gap-4 md:grid-cols-2">
                                {list.map((s) => (
                                    <SeriesCard
                                        key={s.id}
                                        series={s}
                                        kind={k}
                                        members={membersOf(s, entries[k.kind])}
                                        onEdit={() =>
                                            setDialog({
                                                mode: 'edit',
                                                kind: k,
                                                series: s,
                                            })
                                        }
                                        onDelete={() =>
                                            setDialog({
                                                mode: 'delete',
                                                series: s,
                                            })
                                        }
                                    />
                                ))}
                            </ul>
                        )}
                    </section>
                );
            })}

            {dialog && dialog.mode !== 'delete' ? (
                <SeriesDialog
                    kind={dialog.kind}
                    series={dialog.mode === 'edit' ? dialog.series : undefined}
                    entries={entries[dialog.kind.kind]}
                    allSeries={all.items}
                    onSave={(d) =>
                        save(
                            dialog.kind,
                            dialog.mode === 'edit' ? dialog.series : undefined,
                            d,
                        )
                    }
                    onCancel={close}
                />
            ) : null}

            {dialog?.mode === 'delete' ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Confirm deletion"
                >
                    <div className="bg-surface rounded-lg shadow-xl w-full max-w-sm mx-4 p-6">
                        <h2 className="text-lg font-semibold mb-2">
                            Delete series
                        </h2>
                        <p className="text-sm mb-6">
                            Are you sure you want to delete{' '}
                            <strong>{dialog.series.title}</strong> and its
                            reviews? This cannot be undone.
                        </p>
                        <div className="form-actions">
                            <button
                                type="button"
                                className="btn bg-red-600 text-white hover:bg-red-700"
                                onClick={() => {
                                    all.remove(dialog.series.id);
                                    close();
                                }}
                            >
                                Delete
                            </button>
                            <button
                                type="button"
                                className="btn"
                                onClick={close}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function SeriesCard({
    series,
    kind,
    members,
    onEdit,
    onDelete,
}: {
    series: Series;
    kind: Kind;
    members: Entry[];
    onEdit: () => void;
    onDelete: () => void;
}) {
    const count = `${members.length} ${members.length === 1 ? kind.noun : kind.plural}`;
    const blockedId = `series-${series.id}-blocked`;
    return (
        <li className="rounded-lg border border-border bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h3 className="font-medium">{series.title}</h3>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        {count}
                        {series.rating != null ? (
                            <Stars value={series.rating} />
                        ) : null}
                    </div>
                </div>
                <div className="flex shrink-0 gap-2">
                    <button
                        type="button"
                        className="btn"
                        aria-label={`Edit ${series.title}`}
                        onClick={onEdit}
                    >
                        Edit
                    </button>
                    <button
                        type="button"
                        className="btn"
                        aria-label={`Delete ${series.title}`}
                        disabled={members.length > 0}
                        aria-describedby={
                            members.length > 0 ? blockedId : undefined
                        }
                        onClick={onDelete}
                    >
                        Delete
                    </button>
                </div>
            </div>
            {members.length > 0 ? (
                <>
                    <ol className="mt-3 space-y-1 text-sm">
                        {members.map((e) => (
                            <li key={e.id} className="flex gap-2">
                                <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">
                                    {e.seriesPosition ?? '·'}
                                </span>
                                {e.title}
                            </li>
                        ))}
                    </ol>
                    <p
                        id={blockedId}
                        className="mt-3 text-xs text-muted-foreground"
                    >
                        To delete it, take its {kind.plural} out first.
                    </p>
                </>
            ) : null}
            {series.description ? (
                <p className="mt-3 text-sm text-muted-foreground">
                    {series.description}
                </p>
            ) : null}
        </li>
    );
}

/** One editable row: an entry and the position typed for it. */
type Row = { id: number; position: string };

const parsePosition = (s: string): number | null | 'invalid' => {
    if (!s.trim()) return null;
    const n = Number(s);
    return Number.isInteger(n) && n >= 1 ? n : 'invalid';
};

function SeriesDialog({
    kind,
    series,
    entries,
    allSeries,
    onSave,
    onCancel,
}: {
    kind: Kind;
    series?: Series;
    entries: Entry[];
    allSeries: Series[];
    onSave: (draft: Draft) => Promise<void>;
    onCancel: () => void;
}) {
    const [title, setTitle] = useState(series?.title ?? '');
    const [description, setDescription] = useState(series?.description ?? '');
    const [rating, setRating] = useState<number | null>(series?.rating ?? null);
    const [review, setReview] = useState(series?.review ?? '');
    const [rows, setRows] = useState<Row[]>(() =>
        series
            ? membersOf(series, entries).map((e) => ({
                  id: e.id,
                  position:
                      e.seriesPosition == null ? '' : String(e.seriesPosition),
              }))
            : [],
    );
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const byId = new Map(entries.map((e) => [e.id, e]));
    const seriesTitle = new Map(allSeries.map((s) => [s.id, s.title]));
    const available = entries
        .filter((e) => !rows.some((r) => r.id === e.id))
        .sort((a, b) => a.title.localeCompare(b.title));
    const dialogTitle = series
        ? `Edit ${series.title}`
        : `New ${kind.noun} series`;
    const id = (name: string) => `series-${kind.kind}-${name}`;

    function add(entryId: number) {
        setRows((prev) => {
            const taken = prev
                .map((r) => parsePosition(r.position))
                .filter((p): p is number => typeof p === 'number');
            const next = taken.length ? Math.max(...taken) + 1 : 1;
            return [...prev, { id: entryId, position: String(next) }];
        });
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (!title.trim()) {
            setError('Title is required.');
            return;
        }
        const slots: Slot[] = [];
        for (const r of rows) {
            const position = parsePosition(r.position);
            if (position === 'invalid') {
                setError(
                    `The position of ${byId.get(r.id)?.title ?? 'an entry'} must be a whole number from 1.`,
                );
                return;
            }
            slots.push({ id: r.id, position });
        }
        const shared = sharedPosition(slots);
        if (shared !== null) {
            setError(`Two ${kind.plural} can't both be number ${shared}.`);
            return;
        }
        setError(null);
        setSaving(true);
        try {
            await onSave({ title, description, rating, review, slots });
        } catch (err) {
            setError(
                err instanceof Error && err.message
                    ? `Failed to save: ${err.message}`
                    : 'Failed to save the series.',
            );
            setSaving(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
            role="dialog"
            aria-modal="true"
            aria-label={dialogTitle}
        >
            <div className="bg-surface rounded-lg shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto">
                <h2 className="text-xl font-semibold mb-4">{dialogTitle}</h2>
                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label
                            htmlFor={id('title')}
                            className="block text-sm font-medium"
                        >
                            Title{' '}
                            <span className="text-red-500" aria-hidden="true">
                                *
                            </span>
                        </label>
                        <input
                            id={id('title')}
                            className="mt-1 w-full form-input"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                            autoFocus
                        />
                    </div>
                    <div>
                        <label
                            htmlFor={id('description')}
                            className="block text-sm font-medium"
                        >
                            Description
                        </label>
                        <textarea
                            id={id('description')}
                            className="mt-1 w-full form-input"
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </div>

                    <fieldset>
                        <legend className="block text-sm font-medium mb-1">
                            {kind.plural[0].toUpperCase() +
                                kind.plural.slice(1)}{' '}
                            in this series
                        </legend>
                        {rows.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                None yet.
                            </p>
                        ) : (
                            <ul className="space-y-2">
                                {rows.map((r) => {
                                    const entry = byId.get(r.id);
                                    const name = entry?.title ?? `#${r.id}`;
                                    return (
                                        <li
                                            key={r.id}
                                            className="flex items-center gap-2"
                                        >
                                            <input
                                                type="number"
                                                min={1}
                                                step={1}
                                                inputMode="numeric"
                                                className="w-16 form-input"
                                                aria-label={`Position of ${name}`}
                                                value={r.position}
                                                onChange={(e) =>
                                                    setRows((prev) =>
                                                        prev.map((x) =>
                                                            x.id === r.id
                                                                ? {
                                                                      ...x,
                                                                      position:
                                                                          e
                                                                              .target
                                                                              .value,
                                                                  }
                                                                : x,
                                                        ),
                                                    )
                                                }
                                            />
                                            <span className="flex-1 text-sm">
                                                {name}
                                            </span>
                                            <button
                                                type="button"
                                                className="text-xs text-muted-foreground hover:text-red-500 cursor-pointer"
                                                aria-label={`Take ${name} out of the series`}
                                                onClick={() =>
                                                    setRows((prev) =>
                                                        prev.filter(
                                                            (x) =>
                                                                x.id !== r.id,
                                                        ),
                                                    )
                                                }
                                            >
                                                Remove
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        <label
                            htmlFor={id('add')}
                            className="mt-3 block text-sm text-muted-foreground"
                        >
                            Add a {kind.noun}
                        </label>
                        <select
                            id={id('add')}
                            className="mt-1 w-full form-input"
                            value=""
                            onChange={(e) => {
                                if (e.target.value) add(Number(e.target.value));
                            }}
                        >
                            <option value="">Choose a {kind.noun}…</option>
                            {available.map((e) => {
                                const elsewhere =
                                    e.seriesId != null
                                        ? seriesTitle.get(e.seriesId)
                                        : undefined;
                                return (
                                    <option key={e.id} value={e.id}>
                                        {elsewhere
                                            ? `${e.title} (now in ${elsewhere})`
                                            : e.title}
                                    </option>
                                );
                            })}
                        </select>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Positions are release order from 1; leave one blank
                            for a spin-off.
                        </p>
                    </fieldset>

                    <RatingPicker
                        noun="Series"
                        value={rating}
                        onChange={setRating}
                    />
                    <div>
                        <label
                            htmlFor={id('review')}
                            className="block text-sm font-medium"
                        >
                            Review
                        </label>
                        <textarea
                            id={id('review')}
                            className="mt-1 w-full form-input"
                            rows={3}
                            value={review}
                            onChange={(e) => setReview(e.target.value)}
                        />
                    </div>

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
                            {saving ? 'Saving...' : series ? 'Save' : 'Create'}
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
