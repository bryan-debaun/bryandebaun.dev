'use client';

import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import Stars from '@/components/Stars';
import StatusBadge from '@/components/StatusBadge';

/** Columns shared by the catalog kinds, so every table reads the same way. */

export const linkClass =
    'text-[var(--color-norwegian-700)] hover:underline dark:text-[var(--color-white)]';

/** The item's name, linking to its detail page. */
export function titleColumn<T>(
    accessor: keyof T & string,
    header: string,
    href: (item: T) => string,
): ColumnDef<T, unknown> {
    return {
        id: accessor,
        accessorKey: accessor,
        header,
        meta: {
            headerClassName: 'w-1/3',
            cellClassName: 'text-left md:text-center',
        },
        cell: (info) => (
            <div className="text-left md:text-center">
                <Link
                    href={href(info.row.original)}
                    className={linkClass}
                    // The row is a link too: don't navigate twice.
                    onClick={(e) => e.stopPropagation()}
                >
                    {String(info.getValue() ?? '')}
                </Link>
            </div>
        ),
    };
}

/** The personal 1–10 rating as stars, or a dash when unrated. */
export function ratingColumn<T extends { rating?: number | null }>(): ColumnDef<
    T,
    unknown
> {
    return {
        id: 'rating',
        header: 'Rating',
        meta: {
            headerClassName: 'w-28 text-right',
            cellClassName: 'w-28 text-right',
        },
        cell: (info) => {
            const v = info.row.original.rating;
            return typeof v === 'number' ? (
                <div className="flex items-center justify-end gap-2">
                    <Stars value={v} />
                    <span className="text-xs text-[var(--color-norwegian-700)] dark:text-[var(--color-white)]">
                        {Number.isInteger(v) ? String(v) : v.toFixed(1)}
                    </span>
                </div>
            ) : (
                '—'
            );
        },
    };
}

export function statusColumn<T extends { status?: string }>(): ColumnDef<
    T,
    unknown
> {
    return {
        id: 'status',
        accessorKey: 'status',
        header: 'Status',
        meta: {
            headerClassName: 'w-28 text-center',
            cellClassName: 'w-28 text-center',
        },
        cell: (info) => (
            <div className="flex justify-center">
                <StatusBadge status={info.row.original.status} />
            </div>
        ),
    };
}
