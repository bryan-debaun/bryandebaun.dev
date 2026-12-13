'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import Table from '@/components/Table';
import CatalogForm, {
    initialValues,
    type FieldSpec,
    type FormValues,
} from './CatalogForm';
import type { CatalogClient } from '@/lib/catalog/client';
import { useCatalog, type CatalogItem } from '@/lib/catalog/useCatalog';

/**
 * Everything the generic table needs to know about one catalog kind (#170):
 * a new kind is one of these, not a new table, hook and form.
 */
export type CatalogKind<T extends CatalogItem, C, U> = {
    /** Query-cache key, e.g. `books`. */
    key: string;
    /** Singular, capitalised: "Book". */
    noun: string;
    /** Screen-reader caption for the table. */
    caption: string;
    client: CatalogClient<T, C, U>;
    href: (item: T) => string;
    /** The item's name, for labels: its title, or a creator's name. */
    label: (item: T) => string;
    /** The public columns; the admin actions column is added here. */
    columns: ColumnDef<T, unknown>[];
    fields: FieldSpec[];
    /** Form values for an existing item; defaults to reading each field off it. */
    toValues?: (item: T) => FormValues;
    toCreate: (values: FormValues) => Promise<C>;
    toUpdate: (values: FormValues) => Promise<U>;
};

type Props<T extends CatalogItem, C, U> = {
    kind: CatalogKind<T, C, U>;
    /** Server-rendered items, so the first paint needs no fetch. */
    items?: T[];
    /** Show the create, edit and delete controls. */
    isAdmin?: boolean;
};

type Dialog<T> =
    | { mode: 'closed' }
    | { mode: 'create' }
    | { mode: 'edit'; item: T }
    | { mode: 'delete'; item: T };

const btnBase =
    'inline-flex items-center justify-center rounded-md p-2 text-xs text-[var(--color-white)] cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-fjord-600)]';
const btnDanger =
    'bg-gradient-to-b from-red-600 to-red-500 hover:from-red-500 hover:to-red-600';
const btnNeutral =
    'bg-gradient-to-b from-[var(--color-norwegian-600)] to-[var(--color-norwegian-500)] hover:from-[var(--color-norwegian-500)] hover:to-[var(--color-norwegian-600)]';

export default function CatalogTable<T extends CatalogItem, C, U>({
    kind,
    items,
    isAdmin = false,
}: Props<T, C, U>) {
    const router = useRouter();
    const [dialog, setDialog] = useState<Dialog<T>>({ mode: 'closed' });
    const catalog = useCatalog(kind.key, kind.client, items);
    const noun = kind.noun.toLowerCase();

    const columns = useMemo<ColumnDef<T, unknown>[]>(() => {
        if (!isAdmin) return kind.columns;
        const actions: ColumnDef<T, unknown> = {
            id: 'actions',
            header: '',
            meta: {
                headerClassName: 'w-32 text-right',
                cellClassName: 'w-32 text-right',
            },
            cell: (info) => {
                const item = info.row.original;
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
        return [...kind.columns, actions];
    }, [isAdmin, kind, noun]);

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

            <Table
                data={catalog.items}
                columns={columns}
                className="overflow-x-auto rounded-lg border border-[var(--tw-prose-td-borders)] dark:border-[var(--tw-prose-invert-td-borders)] bg-[var(--background)] shadow-sm ring-1 ring-[var(--tw-prose-td-borders)]"
                caption={kind.caption}
                onRowClick={(item) => router.push(kind.href(item))}
                getRowAriaLabel={(item) =>
                    `Open details for ${kind.label(item)}`
                }
            />

            {dialog.mode === 'create' || dialog.mode === 'edit' ? (
                <CatalogForm
                    noun={kind.noun}
                    fields={kind.fields}
                    mode={dialog.mode}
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
                    <div className="bg-[var(--background)] rounded-lg shadow-xl w-full max-w-sm mx-4 p-6">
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
