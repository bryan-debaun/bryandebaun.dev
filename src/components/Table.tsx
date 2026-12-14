'use client';

import React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
    useReactTable,
    getCoreRowModel,
    flexRender,
} from '@tanstack/react-table';

type ColumnMeta = {
    headerClassName?: string;
    cellClassName?: string;
};

function headerClassNameFrom(columnDef: unknown) {
    return (columnDef as { meta?: ColumnMeta })?.meta?.headerClassName ?? '';
}
/** Left-aligned unless the column asks otherwise (two text-* utilities on one
 * element have no guaranteed winner). */
function headerAlign(className: string) {
    return /\btext-(left|center|right)\b/.test(className) ? '' : 'text-left';
}
function cellClassNameFrom(columnDef: unknown) {
    return (columnDef as { meta?: ColumnMeta })?.meta?.cellClassName ?? '';
}

export type TableProps<T> = {
    data: T[];
    columns: ColumnDef<T, unknown>[];
    className?: string;
    caption?: string;
    // Optional: called when a row is activated via click or keyboard
    onRowClick?: (row: T) => void;
    // Optional: provide an accessible label for each row
    getRowAriaLabel?: (row: T) => string;
    // Optional: extra classes for every body row
    rowClassName?: string;
    // Optional: which rows `onRowClick` applies to (default: every row)
    isRowLink?: (row: T) => boolean;
};

export default function Table<T>({
    data,
    columns,
    className,
    caption,
    onRowClick,
    getRowAriaLabel,
    rowClassName,
    isRowLink,
}: TableProps<T>) {
    // Ensure stable references are passed into TanStack Table to avoid memoization pitfalls
    const stableData = React.useMemo(() => data, [data]);
    const stableColumns = React.useMemo(() => columns, [columns]);

    // Create the table instance using stable inputs. Do not memoize the table itself —
    // it returns live functions that must not be memoized.
    // eslint-disable-next-line react-hooks/incompatible-library -- useReactTable returns live functions; this is an expected TanStack pattern
    const table = useReactTable({
        data: stableData,
        columns: stableColumns,
        getCoreRowModel: getCoreRowModel(),
    });

    // The table sits in a backlit card like the rest of the site (#69). The
    // outer box clips row hovers to its rounded corners; the inner one
    // scrolls sideways when the columns don't fit.
    return (
        <div className={`card-glow overflow-hidden ${className ?? ''}`}>
            <div className="table-scroll">
                <table className="min-w-full">
                    {caption ? (
                        <caption className="sr-only">{caption}</caption>
                    ) : null}
                    <thead className="border-b border-border">
                        {table.getHeaderGroups().map((hg) => (
                            <tr key={hg.id}>
                                {hg.headers.map((h) => (
                                    <th
                                        key={h.id}
                                        className={`px-4 py-3 font-mono text-[0.68rem] font-medium uppercase tracking-[0.1em] text-muted-foreground ${headerAlign(headerClassNameFrom(h.column.columnDef))} ${headerClassNameFrom(h.column.columnDef)}`}
                                    >
                                        {flexRender(
                                            h.column.columnDef.header,
                                            h.getContext(),
                                        )}
                                    </th>
                                ))}
                            </tr>
                        ))}
                    </thead>
                    <tbody className="divide-y divide-border">
                        {table.getRowModel().rows.map((row) => {
                            const rowData = row.original as T;
                            const clickable =
                                typeof onRowClick === 'function' &&
                                (isRowLink?.(rowData) ?? true);
                            const baseClasses =
                                'transition-colors hover:bg-accent-subtle/60';
                            const hoverClasses = clickable
                                ? 'cursor-pointer focus:outline-none focus-visible:bg-accent-subtle/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                                : '';
                            return (
                                <tr
                                    key={row.id}
                                    className={`${baseClasses} ${hoverClasses} ${rowClassName ?? ''}`}
                                    {...(clickable
                                        ? {
                                              role: 'link',
                                              tabIndex: 0,
                                              onClick: () => {
                                                  if (onRowClick)
                                                      onRowClick(rowData);
                                              },
                                              onKeyDown: (
                                                  e: React.KeyboardEvent,
                                              ) => {
                                                  if (
                                                      e.key === 'Enter' ||
                                                      e.key === ' '
                                                  ) {
                                                      e.preventDefault();
                                                      if (onRowClick)
                                                          onRowClick(rowData);
                                                  }
                                              },
                                              'aria-label': getRowAriaLabel
                                                  ? getRowAriaLabel(rowData)
                                                  : undefined,
                                          }
                                        : {})}
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <td
                                            key={cell.id}
                                            className={`px-4 py-3.5 whitespace-nowrap text-sm text-foreground ${cellClassNameFrom(cell.column.columnDef)}`}
                                        >
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext(),
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
