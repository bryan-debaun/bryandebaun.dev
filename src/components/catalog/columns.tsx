'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import Stars from '@/components/Stars';
import StatusBadge, { statusLabel } from '@/components/StatusBadge';
import { seriesStatus, type SeriesRow } from '@/lib/catalog/library';

/** Columns shared by the catalog kinds, so every table reads the same way. */

export type ColumnMeta = { headerClassName?: string; cellClassName?: string };

/**
 * One column of a catalog table. A row is an entry or, in the public library,
 * a whole series (#195): `cell` draws an entry, `seriesCell` a series. A
 * column without `seriesCell` is left empty on series rows.
 */
export type CatalogColumn<T> = {
    id: string;
    header: string;
    meta?: ColumnMeta;
    cell: (item: T) => ReactNode;
    seriesCell?: (row: SeriesRow<T>) => ReactNode;
    /** The name column: on a series row, the table draws the series there. */
    isTitle?: boolean;
};

/** A secondary link in a row (an author, a website): quiet until pointed at. */
export const linkClass =
    'text-muted-foreground underline-offset-4 hover:text-accent hover:underline';

/**
 * Columns that step aside on phones. Their content moves into the title
 * cell's second line instead (see `titleColumn`'s `details`).
 */
export const wideOnly = {
    headerClassName: 'hidden sm:table-cell',
    cellClassName: 'hidden sm:table-cell',
};

const dash = <span className="text-muted-foreground">–</span>;

/**
 * People credited on an entry (a book's authors, an album's artists), each
 * linking to their page, on one line that truncates. `empty` when none.
 */
export function NameLinks({
    people,
    href,
    empty = 'Unknown',
}: {
    people: { id: number; name: string }[];
    href: (id: number) => string;
    empty?: string;
}) {
    if (!people.length) return empty;
    return (
        <div className="max-w-[20rem] truncate">
            {people.map((p, i) => (
                <span key={p.id}>
                    {i > 0 ? ', ' : null}
                    <Link
                        href={href(p.id)}
                        className={linkClass}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {p.name}
                    </Link>
                </span>
            ))}
        </div>
    );
}

/** Each value once, in first-seen order. */
export function distinct<V>(values: V[], key: (v: V) => unknown = (v) => v) {
    const seen = new Set<unknown>();
    return values.filter((v) => {
        const k = key(v);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    });
}

/**
 * The item's name, linking to its detail page. `details` are the facts that
 * phones show on a second line under the name, because their own columns are
 * hidden there (e.g. the author, the status).
 */
export function titleColumn<T>(
    accessor: keyof T & string,
    header: string,
    href: (item: T) => string,
    details?: (item: T) => (string | null | undefined)[],
): CatalogColumn<T> {
    return {
        id: accessor,
        header,
        isTitle: true,
        meta: { cellClassName: 'whitespace-normal' },
        cell: (item) => {
            const extra = details?.(item).filter(Boolean) ?? [];
            return (
                <div className="min-w-[10rem]">
                    <Link
                        href={href(item)}
                        className="font-medium text-foreground underline-offset-4 hover:text-accent hover:underline"
                        // The row is a link too: don't navigate twice.
                        onClick={(e) => e.stopPropagation()}
                    >
                        {String(item[accessor] ?? '')}
                    </Link>
                    {extra.length ? (
                        <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">
                            {extra.join(' · ')}
                        </p>
                    ) : null}
                </div>
            );
        },
    };
}

/**
 * A plain text column, with a dash when empty. A list (a game's platforms)
 * reads "PlayStation, PC". On a series row it lists the entries' distinct
 * values (a series on two platforms says both).
 */
export function textColumn<T>(
    accessor: keyof T & string,
    header: string,
    meta?: ColumnMeta,
): CatalogColumn<T> {
    const texts = (v: unknown): string[] =>
        (Array.isArray(v) ? v : [v])
            .filter((x) => x !== undefined && x !== null && x !== '')
            .map(String);
    return {
        id: accessor,
        header,
        meta: {
            headerClassName: meta?.headerClassName,
            cellClassName: `text-muted-foreground ${meta?.cellClassName ?? ''}`,
        },
        cell: (item) => texts(item[accessor]).join(', ') || '–',
        seriesCell: (row) =>
            distinct(row.entries.flatMap((e) => texts(e[accessor]))).join(
                ', ',
            ) || '–',
    };
}

/** An external link, shown without its scheme, or a dash when absent. */
export function externalLinkColumn<T>(
    accessor: keyof T & string,
    header: string,
): CatalogColumn<T> {
    return {
        id: accessor,
        header,
        cell: (item) => {
            const url = item[accessor];
            if (typeof url !== 'string' || !url) return '–';
            // Only web links become links: never a javascript: or data: URL.
            if (!/^https?:\/\//i.test(url)) return url;
            return (
                <a
                    href={url}
                    className={linkClass}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                >
                    {url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </a>
            );
        },
    };
}

/**
 * The personal 1–10 rating: stars and the number on wider screens, just
 * "9/10" on phones. A dash when unrated.
 */
export function Rating({ value }: { value: number | null | undefined }) {
    if (typeof value !== 'number') return dash;
    const n = Number.isInteger(value) ? String(value) : value.toFixed(1);
    return (
        <div className="flex items-center justify-end gap-2">
            <span className="hidden sm:inline-flex">
                <Stars value={value} />
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">
                {n}
                <span className="sm:hidden">/10</span>
            </span>
        </div>
    );
}

/** The rating column. A series shows its own rating, not its entries'. */
export function ratingColumn<
    T extends { rating?: number | null },
>(): CatalogColumn<T> {
    return {
        id: 'rating',
        header: 'Rating',
        meta: {
            headerClassName: 'text-right',
            cellClassName: 'text-right',
        },
        cell: (item) => <Rating value={item.rating} />,
        seriesCell: (row) => <Rating value={row.series.rating} />,
    };
}

/**
 * Reading, watching or playing status, as a badge (folded away on phones).
 * A series is completed when every entry is.
 */
export function statusColumn<
    T extends { status?: string },
>(): CatalogColumn<T> {
    return {
        id: 'status',
        header: 'Status',
        meta: wideOnly,
        cell: (item) => <StatusBadge status={item.status} />,
        seriesCell: (row) => <StatusBadge status={seriesStatus(row.entries)} />,
    };
}

/** The status in words, for a title column's phone-only second line. */
export const statusDetail = (item: { status?: string }) =>
    item.status ? statusLabel(item.status) : null;
