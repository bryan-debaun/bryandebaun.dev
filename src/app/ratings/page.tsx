import type { Metadata } from 'next';
import { listBooks } from '@/lib/catalog/server';

export const metadata: Metadata = {
    title: 'My Ratings — Bryan DeBaun',
    description:
        'Bryan DeBaun’s personal book ratings and short reviews from his reading library.',
};

// Live MCP data on every request. Explicit so `next build` never prerenders it:
// a build without MCP access must not fail, and must not bake in an empty list.
export const dynamic = 'force-dynamic';

export default async function Page() {
    // Ratings are embedded in books. A failed read throws and renders
    // ./error.tsx, not "No ratings found" (#164).
    const { books } = await listBooks();
    const booksWithRatings = books.filter((b) => typeof b.rating === 'number');

    return (
        <div className="prose prose-norwegian dark:prose-invert max-w-none">
            <h2>My Ratings</h2>
            {booksWithRatings.length === 0 ? (
                <p>No ratings found.</p>
            ) : (
                <ul>
                    {booksWithRatings.map((b) => (
                        <li key={b.id}>
                            {b.title} — {b.rating}
                            {b.review ? (
                                <p className="ml-4 text-sm">{b.review}</p>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
