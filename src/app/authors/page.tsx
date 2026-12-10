import type { Metadata } from 'next';
import type { Author } from '@bryandebaun/mcp-client';

export const metadata: Metadata = {
    title: 'Authors — Bryan DeBaun',
    description:
        'Authors featured in Bryan DeBaun’s reading library and book collection.',
};

// Live MCP data on every request. Explicit so `next build` never prerenders it:
// a build without MCP access must not fail, and must not bake in an empty list.
export const dynamic = 'force-dynamic';

export default async function Page() {
    // Use service wrapper to fetch authors
    const { listAuthors } = await import('@/lib/services/authors');
    const authors = await listAuthors();

    return (
        <div className="prose prose-norwegian dark:prose-invert max-w-none">
            <h2>Authors</h2>
            {authors.length === 0 ? (
                <p>No authors found.</p>
            ) : (
                <ul>
                    {authors.map((a: Author) => (
                        <li key={a.id}>{a.name}</li>
                    ))}
                </ul>
            )}
        </div>
    );
}
