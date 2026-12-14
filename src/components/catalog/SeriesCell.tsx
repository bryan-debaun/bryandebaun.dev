'use client';

import Link from 'next/link';
import { seriesProgress, type SeriesRow } from '@/lib/catalog/library';
import { statusLabel } from '@/components/StatusBadge';

/**
 * A series in the library (#195): its title, a summary, and its entries in
 * order behind a disclosure, each linking to its own page.
 */
export default function SeriesCell<
    T extends { id: number; seriesPosition?: number | null; status?: string },
>({
    row,
    href,
    label,
    nouns,
    open,
    onToggle,
}: {
    row: SeriesRow<T>;
    href: (item: T) => string;
    label: (item: T) => string;
    nouns: { one: string; many: string };
    open: boolean;
    onToggle: () => void;
}) {
    const listId = `series-${row.series.id}-entries`;
    return (
        <div className="min-w-[10rem]">
            <button
                type="button"
                className="group inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-left font-medium text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-expanded={open}
                aria-controls={listId}
                onClick={onToggle}
            >
                <span className="underline-offset-4 group-hover:text-accent group-hover:underline">
                    {row.series.title}
                </span>
                <svg
                    className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                >
                    <path
                        fillRule="evenodd"
                        d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                        clipRule="evenodd"
                    />
                </svg>
            </button>
            <p className="mt-0.5 text-xs text-muted-foreground">
                Series · {seriesProgress(row.entries, nouns)}
            </p>
            {open ? (
                <ol id={listId} className="mt-2 space-y-1">
                    {row.entries.map((e) => (
                        <li key={e.id} className="flex items-baseline gap-2">
                            <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                                {e.seriesPosition ?? '·'}
                            </span>
                            <Link
                                href={href(e)}
                                className="text-sm text-foreground underline-offset-4 hover:text-accent hover:underline"
                            >
                                {label(e)}
                            </Link>
                            {e.status === 'COMPLETED' ? (
                                <span className="text-xs text-muted-foreground">
                                    {statusLabel(e.status)}
                                </span>
                            ) : null}
                        </li>
                    ))}
                </ol>
            ) : null}
        </div>
    );
}
