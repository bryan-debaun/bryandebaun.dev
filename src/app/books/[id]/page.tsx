import StatusBadge from '@/components/StatusBadge';
import BackButton from '@/components/BackButton';
import Link from 'next/link';
import { formatDate } from '@/lib/dates';
import BookEnrich from '@/components/BookEnrich';
import { notFound } from 'next/navigation';
import { getBook } from '@/lib/catalog/server';
import { RatingSection } from '@/components/catalog/CatalogDetail';

export default async function BookPage({
    params,
}: {
    params: { id: string } | Promise<{ id: string }>;
}) {
    const p = await params;
    const id = Number(p.id);

    // A missing book (upstream 404) is a real 404. Any other upstream failure
    // throws from the service and renders ./error.tsx (issue #164).
    const book = await getBook(id);
    if (!book) notFound();

    // Try server-side enrichment via OpenLibrary so we can show suggestions immediately
    let initialMetadata:
        | import('@/lib/services/openLibrary').OpenLibraryMetadata
        | null = null;
    try {
        const { fetchByIsbn } = await import('@/lib/services/openLibrary');
        initialMetadata = await fetchByIsbn(book.isbn);
    } catch {
        // ignore enrichment failures — we still render the page
    }

    return (
        <main className="p-6">
            <div className="mb-4 grid grid-cols-1 md:grid-cols-3 items-center gap-4">
                <div className="flex items-center">
                    <BackButton fallbackHref="/books" />
                </div>

                <div className="text-center">
                    <h1 className="text-2xl font-semibold">{book.title}</h1>
                </div>

                <div className="flex justify-end">
                    {/* reserved for page actions */}
                </div>
            </div>

            <div className="mb-4 flex items-center justify-center gap-3">
                <StatusBadge status={book.status} />
            </div>

            {/* If OpenLibrary suggested metadata exists, prefer it as the canonical section. Otherwise fall back to Description + Details */}
            {initialMetadata ? (
                <div className="mb-6">
                    <BookEnrich
                        bookId={book.id}
                        isbn={book.isbn}
                        initialMetadata={initialMetadata}
                        serverAuthors={book.authors}
                    />
                </div>
            ) : (
                <>
                    <section className="mb-6">
                        <h2 className="text-lg font-medium">Description</h2>
                        <p className="mt-2 text-sm text-muted-foreground text-center">
                            {book.description ?? 'No description'}
                        </p>
                    </section>

                    <section className="mb-6">
                        <h2 className="text-lg font-medium">Details</h2>
                        <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-center">
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    ISBN
                                </dt>
                                <dd className="mt-1">{book.isbn ?? '–'}</dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Author
                                </dt>
                                <dd className="mt-1">
                                    {book.authors?.length ? (
                                        book.authors.map(
                                            (
                                                a: {
                                                    author?: {
                                                        id?: number;
                                                        name?: string;
                                                    };
                                                    id?: number;
                                                    name?: string;
                                                },
                                                i: number,
                                            ) => {
                                                const authorId =
                                                    a?.author?.id ?? a?.id;
                                                const name =
                                                    a?.author?.name ??
                                                    a?.name ??
                                                    'Unknown';
                                                return (
                                                    <span
                                                        key={`${authorId ?? name}-${i}`}
                                                    >
                                                        {authorId ? (
                                                            <Link
                                                                href={`/authors/${authorId}`}
                                                                className="text-accent hover:underline"
                                                            >
                                                                {name}
                                                            </Link>
                                                        ) : (
                                                            <span>{name}</span>
                                                        )}
                                                        {i <
                                                        (book.authors?.length ??
                                                            0) -
                                                            1
                                                            ? ', '
                                                            : ''}
                                                    </span>
                                                );
                                            },
                                        )
                                    ) : (
                                        <span>Unknown</span>
                                    )}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Published
                                </dt>
                                <dd className="mt-1">
                                    {formatDate(book.publishedAt)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">
                                    Updated
                                </dt>
                                <dd className="mt-1">
                                    {formatDate(book.updatedAt)}
                                </dd>
                            </div>
                        </dl>
                    </section>
                </>
            )}

            <RatingSection item={book} />
        </main>
    );
}
