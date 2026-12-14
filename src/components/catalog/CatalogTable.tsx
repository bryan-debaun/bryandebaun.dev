'use client';

import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Series } from '@bryandebaun/mcp-client';
import Table from '@/components/Table';
import CatalogForm, {
    initialValues,
    type FieldSpec,
    type FormValues,
} from './CatalogForm';
import type { CatalogColumn } from './columns';
import Pager from './Pager';
import SeriesCell from './SeriesCell';
import type { CatalogClient } from '@/lib/catalog/client';
import type { TitleLookup } from '@/lib/catalog/lookup';
import {
    entryRows,
    formatSort,
    groupRows,
    pageCount,
    pageOf,
    parsePage,
    parseSort,
    sortRows,
    type LibraryEntry,
    type LibraryRow,
    type SeriesRow,
    type Sort,
    type SortKey,
} from '@/lib/catalog/library';
import { seriesClient } from '@/lib/catalog/series';
import { startNavigation } from '@/lib/navigation-pending';
import { useCatalog } from '@/lib/catalog/useCatalog';
import { useListParams } from '@/lib/catalog/useListParams';

/**
 * Everything the generic table needs to know about one catalog kind (#170):
 * a new kind is one of these, not a new table, hook and form.
 */
export type CatalogKind<T extends LibraryEntry, C, U> = {
    /** Query-cache key, and the plural in words, e.g. `books`. */
    key: string;
    /** Singular, capitalised: "Book". */
    noun: string;
    /** Screen-reader caption for the table. */
    caption: string;
    /** The kind of series its entries go in; omit for kinds without series. */
    seriesKind?: Series['kind'];
    client: CatalogClient<T, C, U>;
    href: (item: T) => string;
    /** The item's name, for labels: its title, or a creator's name. */
    label: (item: T) => string;
    /** Published or released, for the date sort; omit for undated kinds. */
    date?: (item: T) => string | null | undefined;
    /** The date in words for the sort menu: "Published", "Released". */
    dateLabel?: string;
    /** The public columns; the admin actions column is added here. */
    columns: CatalogColumn<T>[];
    fields: FieldSpec[];
    /** Form values for an existing item; defaults to reading each field off it. */
    toValues?: (item: T) => FormValues;
    toCreate: (values: FormValues) => Promise<C>;
    toUpdate: (values: FormValues) => Promise<U>;
    /** Title suggestions and lookups from an open catalog (#213). */
    lookup?: TitleLookup;
};

type Props<T extends LibraryEntry, C, U> = {
    kind: CatalogKind<T, C, U>;
    /** Server-rendered items, so the first paint needs no fetch. */
    items?: T[];
    /**
     * This kind's series. Given, the public list shows each series as one
     * row; the admin list always shows every entry on its own.
     */
    series?: Series[];
    /** Show the create, edit and delete controls. */
    isAdmin?: boolean;
};

/** The sorts a kind offers, in menu order. */
function sortKeys<T extends LibraryEntry>(
    kind: CatalogKind<T, unknown, unknown>,
): SortKey[] {
    const keys: SortKey[] = ['added', 'title'];
    if (kind.date) keys.push('date');
    if (kind.columns.some((c) => c.id === 'rating')) keys.push('rating');
    return keys;
}

function sortOptions<T extends LibraryEntry>(
    kind: CatalogKind<T, unknown, unknown>,
): { value: string; label: string }[] {
    const title = kind.columns.find((c) => c.isTitle)?.header ?? 'Title';
    const labels: Record<SortKey, [string, string]> = {
        added: ['Recently added', 'First added'],
        title: [`${title}, Z–A`, `${title}, A–Z`],
        date: [
            `${kind.dateLabel ?? 'Date'}, newest`,
            `${kind.dateLabel ?? 'Date'}, oldest`,
        ],
        rating: ['Highest rated', 'Lowest rated'],
    };
    return sortKeys(kind).flatMap((key) => {
        const [desc, asc] = labels[key];
        // Titles read A–Z first; everything else newest or highest first.
        const both = [
            { value: `${key}-desc`, label: desc },
            { value: `${key}-asc`, label: asc },
        ];
        return key === 'title' ? both.reverse() : both;
    });
}

type Dialog<T> =
    | { mode: 'closed' }
    | { mode: 'create' }
    | { mode: 'edit'; item: T }
    | { mode: 'delete'; item: T };

const btnBase =
    'inline-flex items-center justify-center rounded-md p-2 text-xs text-white cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const btnDanger =
    'bg-gradient-to-b from-red-600 to-red-500 hover:from-red-500 hover:to-red-600';
const btnNeutral = 'bg-primary hover:brightness-110';

/** Series titles by id, for the admin's Series column. */
const SeriesTitles = createContext<Map<number, string>>(new Map());

function SeriesPlace({ item }: { item: LibraryEntry }) {
    const titles = useContext(SeriesTitles);
    const title = item.seriesId == null ? undefined : titles.get(item.seriesId);
    if (!title) return '–';
    return item.seriesPosition == null
        ? title
        : `${title} #${item.seriesPosition}`;
}

/** The admin's Series column: which series an entry is in, and where. */
const seriesColumn = <T extends LibraryEntry>(): ColumnDef<
    LibraryRow<T>,
    unknown
> => ({
    id: 'series',
    header: 'Series',
    meta: { cellClassName: 'text-muted-foreground' },
    cell: (info) => {
        const row = info.row.original;
        return row.type === 'entry' ? <SeriesPlace item={row.item} /> : null;
    },
});

/** Which series are expanded, for the series rows' title cells. */
const SeriesView = createContext<{
    isOpen: (seriesId: number) => boolean;
    toggle: (seriesId: number) => void;
    nouns: { one: string; many: string };
}>({ isOpen: () => false, toggle: () => {}, nouns: { one: '', many: '' } });

function SeriesTitle<T extends LibraryEntry>({
    row,
    kind,
}: {
    row: SeriesRow<T>;
    kind: Pick<CatalogKind<T, unknown, unknown>, 'href' | 'label'>;
}) {
    const view = useContext(SeriesView);
    return (
        <SeriesCell
            row={row}
            href={kind.href}
            label={kind.label}
            nouns={view.nouns}
            open={view.isOpen(row.series.id)}
            onToggle={() => view.toggle(row.series.id)}
        />
    );
}

/** A kind's columns over library rows: an entry, or a whole series. */
function rowColumns<T extends LibraryEntry, C, U>(
    kind: CatalogKind<T, C, U>,
): ColumnDef<LibraryRow<T>, unknown>[] {
    return kind.columns.map((c) => ({
        id: c.id,
        header: c.header,
        meta: c.meta,
        cell: (info) => {
            const row = info.row.original;
            if (row.type === 'entry') return c.cell(row.item);
            if (c.isTitle) {
                return (
                    <SeriesTitle
                        row={row}
                        kind={kind as CatalogKind<T, unknown, unknown>}
                    />
                );
            }
            return c.seriesCell?.(row) ?? null;
        },
    }));
}

export default function CatalogTable<T extends LibraryEntry, C, U>({
    kind,
    items,
    series,
    isAdmin = false,
}: Props<T, C, U>) {
    const router = useRouter();
    const [dialog, setDialog] = useState<Dialog<T>>({ mode: 'closed' });
    const catalog = useCatalog(kind.key, kind.client, items);
    const noun = kind.noun.toLowerCase();
    const nouns = { one: noun, many: kind.key };
    const top = useRef<HTMLDivElement>(null);

    // The admin's series stay live: one made on the Series tab is offered
    // here without a reload. The public list uses the series it was given.
    const liveSeries = useQuery({
        queryKey: ['catalog', 'series'],
        queryFn: () => seriesClient.list(),
        initialData: isAdmin ? series : undefined,
        staleTime: 60_000,
        enabled: isAdmin && kind.seriesKind !== undefined,
    });
    const kindSeries = useMemo(
        () => (liveSeries.data ?? []).filter((s) => s.kind === kind.seriesKind),
        [liveSeries.data, kind.seriesKind],
    );
    const seriesTitles = useMemo(
        () => new Map(kindSeries.map((s) => [s.id, s.title])),
        [kindSeries],
    );

    const keys = sortKeys(kind as CatalogKind<T, unknown, unknown>);
    const view = useListParams(keys);
    const facts = { label: kind.label, date: kind.date };
    const grouped = !isAdmin && series !== undefined;
    const rows = sortRows(
        grouped
            ? groupRows(catalog.items, series ?? [], facts)
            : entryRows(catalog.items),
        view.sort,
        facts,
    );
    const pages = pageCount(rows.length);
    const page = parsePage(view.page, pages);
    const visible = pageOf(rows, page);

    function goToPage(target: number) {
        view.setPage(target);
        // Bring the top of the list back into view, not the top of the page.
        const el = top.current;
        if (el && el.getBoundingClientRect().top < 0) {
            el.scrollIntoView({ block: 'start' });
        }
    }

    // Built once per kind: TanStack renders each cell function as a
    // component, so a new function every render would remount every cell
    // (and drop focus from a series' toggle). What changes goes by context.
    const columns = useMemo(() => rowColumns(kind), [kind]);

    const withActions = useMemo<ColumnDef<LibraryRow<T>, unknown>[]>(() => {
        if (!isAdmin) return columns;
        const actions: ColumnDef<LibraryRow<T>, unknown> = {
            id: 'actions',
            header: '',
            meta: {
                headerClassName: 'w-32 text-right',
                cellClassName: 'w-32 text-right',
            },
            cell: (info) => {
                const row = info.row.original;
                if (row.type !== 'entry') return null;
                const item = row.item;
                const label = kind.label(item);
                return (
                    <div className="flex items-center justify-end gap-1">
                        <button
                            type="button"
                            className={`${btnBase} ${btnNeutral}`}
                            aria-label={`Edit ${label}`}
                            title={`Edit ${noun}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                setDialog({ mode: 'edit', item });
                            }}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                viewBox="0 0 20 20"
                                fill="currentColor"
                                aria-hidden="true"
                            >
                                <path d="M13.586 3.586a2 2 0 112.828 2.828l-9 9A2 2 0 0116 10H4a1 1 0 100 2h12a4 4 0 004-4V8a1 1 0 00-1-1h-1.586zM2 14a1 1 0 011-1h.01a1 1 0 110 2H3a1 1 0 01-1-1z" />
                                <path d="M3 6a1 1 0 011-1h9.172l-3.536 3.536A2 2 0 009 10H4a1 1 0 01-1-1V6z" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            className={`${btnBase} ${btnDanger}`}
                            aria-label={`Delete ${label}`}
                            title={`Delete ${noun}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                setDialog({ mode: 'delete', item });
                            }}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                viewBox="0 0 20 20"
                                fill="currentColor"
                                aria-hidden="true"
                            >
                                <path
                                    fillRule="evenodd"
                                    d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                                    clipRule="evenodd"
                                />
                            </svg>
                        </button>
                    </div>
                );
            },
        };
        return kind.seriesKind
            ? [...columns, seriesColumn<T>(), actions]
            : [...columns, actions];
    }, [isAdmin, columns, kind, noun]);

    const close = () => setDialog({ mode: 'closed' });

    return (
        <div>
            {isAdmin && (
                <div className="flex justify-end mb-4">
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => setDialog({ mode: 'create' })}
                    >
                        + New {kind.noun}
                    </button>
                </div>
            )}

            {isAdmin && catalog.removeError ? (
                <p className="mb-4 text-sm text-red-600" role="alert">
                    Failed to delete {noun}: {catalog.removeError.message}
                </p>
            ) : null}

            <SeriesTitles.Provider value={seriesTitles}>
                <SeriesView.Provider
                    value={{
                        isOpen: view.isOpen,
                        toggle: view.toggleOpen,
                        nouns,
                    }}
                >
                    <div ref={top} className="scroll-mt-24">
                        {rows.length > 1 ? (
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm text-muted-foreground">
                                    {catalog.items.length}{' '}
                                    {catalog.items.length === 1
                                        ? nouns.one
                                        : nouns.many}
                                </p>
                                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                                    Sort
                                    <select
                                        className="rounded-md border border-border bg-surface py-1.5 pl-2.5 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        value={formatSort(view.sort)}
                                        onChange={(e) =>
                                            view.setSort(
                                                parseSort(
                                                    e.target.value,
                                                    keys,
                                                ) as Sort,
                                            )
                                        }
                                    >
                                        {sortOptions(
                                            kind as CatalogKind<
                                                T,
                                                unknown,
                                                unknown
                                            >,
                                        ).map((o) => (
                                            <option
                                                key={o.value}
                                                value={o.value}
                                            >
                                                {o.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                        ) : null}

                        <Table
                            data={visible}
                            columns={withActions}
                            caption={
                                pages > 1
                                    ? `${kind.caption}, page ${page} of ${pages}`
                                    : kind.caption
                            }
                            isRowLink={(row) => row.type === 'entry'}
                            onRowClick={(row) => {
                                if (row.type === 'entry') {
                                    startNavigation();
                                    router.push(kind.href(row.item));
                                }
                            }}
                            getRowAriaLabel={(row) =>
                                row.type === 'entry'
                                    ? `Open details for ${kind.label(row.item)}`
                                    : `${row.series.title} series`
                            }
                        />

                        <Pager
                            page={page}
                            pages={pages}
                            label={`Pages of ${nouns.many}`}
                            href={view.pageHref}
                            onGo={goToPage}
                        />
                    </div>
                </SeriesView.Provider>
            </SeriesTitles.Provider>

            {dialog.mode === 'create' || dialog.mode === 'edit' ? (
                <CatalogForm
                    noun={kind.noun}
                    fields={kind.fields}
                    mode={dialog.mode}
                    lookup={kind.lookup}
                    series={kindSeries}
                    initial={
                        dialog.mode === 'edit'
                            ? (kind.toValues?.(dialog.item) ??
                              initialValues(kind.fields, dialog.item))
                            : initialValues(kind.fields)
                    }
                    onSubmit={async (values) => {
                        if (dialog.mode === 'edit') {
                            await catalog.update(
                                dialog.item.id,
                                await kind.toUpdate(values),
                            );
                        } else {
                            await catalog.create(await kind.toCreate(values));
                        }
                        close();
                    }}
                    onCancel={close}
                />
            ) : null}

            {dialog.mode === 'delete' ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Confirm deletion"
                >
                    <div className="bg-surface rounded-lg shadow-xl w-full max-w-sm mx-4 p-6">
                        <h2 className="text-lg font-semibold mb-2">
                            Delete {kind.noun}
                        </h2>
                        <p className="text-sm mb-6">
                            Are you sure you want to delete{' '}
                            <strong>{kind.label(dialog.item)}</strong>? This
                            cannot be undone.
                        </p>
                        <div className="form-actions">
                            <button
                                type="button"
                                className="btn bg-red-600 text-white hover:bg-red-700"
                                onClick={() => {
                                    catalog.remove(dialog.item.id);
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
