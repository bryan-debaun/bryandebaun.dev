import Link from 'next/link';
import { notFound } from 'next/navigation';
import BackButton from '@/components/BackButton';

export default async function AuthorPage({
    params,
}: {
    params: { id: string } | Promise<{ id: string }>;
}) {
    const p = await params;
    const id = Number(p.id);

    // A missing author (upstream 404) is a real 404. Any other upstream failure
    // throws from the service and renders ./error.tsx (issue #164).
    const { getAuthorById } = await import('@/lib/services/authors');
    const author = await getAuthorById(id);
    if (!author) notFound();

    return (
        <main className="p-6">
            <div className="mb-4 grid grid-cols-1 md:grid-cols-3 items-center gap-4">
                <div className="flex items-center">
                    <BackButton fallbackHref="/authors" />
                </div>

                <div className="text-center">
                    <h1 className="text-2xl font-semibold">{author.name}</h1>
                </div>

                <div className="flex justify-end">
                    {/* reserved for page actions */}
                </div>
            </div>

            <div className="mb-4 text-sm text-[var(--color-norwegian-700)]">
                {author.bio ?? 'No bio available'}
            </div>

            <section>
                <h2 className="text-lg font-medium">Books by this author</h2>
                <div className="mt-2 space-y-2">
                    {author.books?.length ? (
                        author.books.map(
                            (b: { id?: number; title?: string }, i: number) => (
                                <div
                                    key={b?.id ?? `${b?.title ?? 'book'}-${i}`}
                                    className="text-sm"
                                >
                                    <Link
                                        href={`/books/${b?.id ?? ''}`}
                                        className="text-[var(--color-norwegian-700)] hover:underline dark:text-[var(--color-white)]"
                                    >
                                        {b.title}
                                    </Link>
                                </div>
                            ),
                        )
                    ) : (
                        <div className="text-sm text-gray-500">
                            No books listed
                        </div>
                    )}
                </div>
            </section>
        </main>
    );
}
