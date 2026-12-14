'use client';

import type {
    AuthorWithBooks,
    BookDraft,
    BookWithAuthors,
    CreateAuthorRequest,
    CreateBookRequest,
    Series,
    UpdateBookRequest,
} from '@bryandebaun/mcp-client';
import CatalogTable, { type CatalogKind } from './CatalogTable';
import { initialValues, toRequestBody, type FieldSpec } from './CatalogForm';
import {
    distinct,
    NameLinks,
    type CatalogColumn,
    ratingColumn,
    statusColumn,
    statusDetail,
    titleColumn,
    wideOnly,
} from './columns';
import { catalogClient, idsByName } from '@/lib/catalog/client';
import {
    bookDraftValues,
    fetchDraft,
    fetchSuggestions,
    type TitleLookup,
} from '@/lib/catalog/lookup';
import { isValidIsbn, normalizeIsbn } from '@/lib/isbn';

const href = (b: BookWithAuthors) => `/books/${b.id}`;

const authorHref = (id: number) => `/authors/${id}`;

const authorsColumn: CatalogColumn<BookWithAuthors> = {
    id: 'authors',
    header: 'Author',
    meta: wideOnly,
    cell: (b) => <NameLinks people={b.authors ?? []} href={authorHref} />,
    // A series names each of its authors once.
    seriesCell: (row) => (
        <NameLinks
            people={distinct(
                row.entries.flatMap((b) => b.authors ?? []),
                (a) => a.id,
            )}
            href={authorHref}
        />
    ),
};

const fields: FieldSpec[] = [
    { type: 'text', name: 'title', label: 'Title', required: true },
    { type: 'status' },
    { type: 'textarea', name: 'description', label: 'Description' },
    { type: 'text', name: 'isbn', label: 'ISBN' },
    { type: 'date', name: 'publishedAt', label: 'Published Date' },
    { type: 'rating' },
    { type: 'series' },
    {
        type: 'tags',
        name: 'authors',
        label: 'Authors',
        hint: 'Press Enter to add. Existing authors are matched by name; new names create a new author entry.',
    },
];

const authors = catalogClient<AuthorWithBooks, CreateAuthorRequest>({
    path: 'authors',
    listKey: 'authors',
});

/** Open Library, through the admin routes (#213); the ISBN is looked up too (#204). */
const lookup: TitleLookup = {
    sourceName: 'Open Library',
    sourceUrl: 'https://openlibrary.org',
    suggest: (q, signal) => fetchSuggestions('books', q, signal),
    lookup: async (isbn) =>
        bookDraftValues(
            await fetchDraft<BookDraft>(
                'books',
                'isbn',
                normalizeIsbn(isbn) ?? isbn,
            ),
        ),
    byField: {
        name: 'isbn',
        invalid: (v) =>
            isValidIsbn(v) ? null : "That isn't a valid ISBN-10 or ISBN-13.",
        notFound: 'No book found for that ISBN.',
    },
};

export const bookKind: CatalogKind<
    BookWithAuthors,
    CreateBookRequest,
    UpdateBookRequest
> = {
    key: 'books',
    noun: 'Book',
    caption: 'Books list',
    seriesKind: 'book',
    client: catalogClient<
        BookWithAuthors,
        CreateBookRequest,
        UpdateBookRequest
    >({ path: 'books', listKey: 'books' }),
    href,
    label: (b) => b.title,
    date: (b) => b.publishedAt,
    dateLabel: 'Published',
    columns: [
        titleColumn<BookWithAuthors>('title', 'Title', href, (b) => [
            b.authors?.map((a) => a.name).join(', '),
            statusDetail(b),
        ]),
        authorsColumn,
        ratingColumn<BookWithAuthors>(),
        statusColumn<BookWithAuthors>(),
    ],
    fields,
    lookup,
    toValues: (b) => ({
        ...initialValues(fields, b),
        authors: (b.authors ?? []).map((a) => a.name),
    }),
    async toCreate(values) {
        const authorIds = await idsByName(authors, values.authors as string[]);
        return {
            ...toRequestBody(fields, values, 'create'),
            ...(authorIds.length ? { authorIds } : {}),
        } as CreateBookRequest;
    },
    async toUpdate(values) {
        // Always sent on edit, so removing every author clears them.
        const authorIds = await idsByName(authors, values.authors as string[]);
        return {
            ...toRequestBody(fields, values, 'edit'),
            authorIds,
        } as UpdateBookRequest;
    },
};

type Props = {
    books?: BookWithAuthors[];
    series?: Series[];
    isAdmin?: boolean;
};

/** The books table, on the shared catalog table. */
export function BooksTable({ books, series, isAdmin }: Props) {
    return (
        <CatalogTable
            kind={bookKind}
            items={books}
            series={series}
            isAdmin={isAdmin}
        />
    );
}
