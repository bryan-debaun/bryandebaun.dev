'use client';

import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import Stars from '@/components/Stars';
import StatusBadge, { statusLabel } from '@/components/StatusBadge';

/** Columns shared by the catalog kinds, so every table reads the same way. */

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
): ColumnDef<T, unknown> {
    return {
        id: accessor,
        accessorKey: accessor,
        header,
        meta: { cellClassName: 'whitespace-normal' },
        cell: (info) => {
            const item = info.row.original;
            const extra = details?.(item).filter(Boolean) ?? [];
            return (
                <div className="min-w-[10rem]">
                    <Link
                        href={href(item)}
                        className="font-medium text-foreground underline-offset-4 hover:text-accent hover:underline"
                        // The row is a link too: don't navigate twice.
                        onClick={(e) => e.stopPropagation()}
                    >
                        {String(info.getValue() ?? '')}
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

/** A plain text column, with a dash when empty. */
export function textColumn<T>(
    accessor: keyof T & string,
    header: string,
    meta?: { headerClassName?: string; cellClassName?: string },
): ColumnDef<T, unknown> {
    return {
        id: accessor,
        accessorKey: accessor,
        header,
        meta: {
            headerClassName: meta?.headerClassName,
            cellClassName: `text-muted-foreground ${meta?.cellClassName ?? ''}`,
        },
        cell: (info) => {
            const v = info.getValue();
            return v === undefined || v === null || v === '' ? '–' : String(v);
        },
    };
}

/** An external link, shown without its scheme, or a dash when absent. */
export function externalLinkColumn<T>(
    accessor: keyof T & string,
    header: string,
): ColumnDef<T, unknown> {
    return {
        id: accessor,
        accessorKey: accessor,
        header,
        cell: (info) => {
            const url = info.getValue();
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
export function ratingColumn<T extends { rating?: number | null }>(): ColumnDef<
    T,
    unknown
> {
    return {
        id: 'rating',
        header: 'Rating',
        meta: {
            headerClassName: 'text-right',
            cellClassName: 'text-right',
        },
        cell: (info) => {
            const v = info.row.original.rating;
            if (typeof v !== 'number') {
                return <span className="text-muted-foreground">–</span>;
            }
            const n = Number.isInteger(v) ? String(v) : v.toFixed(1);
            return (
                <div className="flex items-center justify-end gap-2">
                    <span className="hidden sm:inline-flex">
                        <Stars value={v} />
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                        {n}
                        <span className="sm:hidden">/10</span>
                    </span>
                </div>
            );
        },
    };
}

/** Reading, watching or playing status, as a badge (folded away on phones). */
export function statusColumn<T extends { status?: string }>(): ColumnDef<
    T,
    unknown
> {
    return {
        id: 'status',
        accessorKey: 'status',
        header: 'Status',
        meta: wideOnly,
        cell: (info) => <StatusBadge status={info.row.original.status} />,
    };
}

/** The status in words, for a title column's phone-only second line. */
export const statusDetail = (item: { status?: string }) =>
    item.status ? statusLabel(item.status) : null;
