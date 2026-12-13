import Link from 'next/link';
import { notFound } from 'next/navigation';
import Breadcrumbs, { mediaTrail } from '@/components/Breadcrumbs';
import { getAuthor } from '@/lib/catalog/server';

export default async function AuthorPage({
    params,
}: {
    params: { id: string } | Promise<{ id: string }>;
}) {
    const p = await params;
    const id = Number(p.id);

    // A missing author (upstream 404) is a real 404. Any other upstream failure
    // throws from the service and renders ./error.tsx (issue #164).
    const author = await getAuthor(id);
    if (!author) notFound();

    return (
        <main className="p-6">
            <Breadcrumbs
                trail={mediaTrail('books', 'Books')}
                current={author.name}
            />
            <h1 className="mb-4 text-center text-2xl font-semibold">
                {author.name}
            </h1>

            <div className="mb-4 text-sm text-muted-foreground">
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
                                        className="text-accent hover:underline"
                                    >
                                        {b.title}
                                    </Link>
                                </div>
                            ),
                        )
                    ) : (
                        <div className="text-sm text-muted-foreground">
                            No books listed
                        </div>
                    )}
                </div>
            </section>
        </main>
    );
}
