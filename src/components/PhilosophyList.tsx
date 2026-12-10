import Link from 'next/link';
import { listPublishedArticles } from '@/lib/services/articles';
import { withBuildFallback } from '@/lib/build-phase';

/**
 * Recent writing, shown on the static /about page. A build without MCP access
 * renders nothing here instead of failing the build (see withBuildFallback).
 */

export default async function PhilosophyList({
    limit = 5,
}: {
    limit?: number;
}) {
    const posts = (
        await withBuildFallback(
            'PhilosophyList',
            () => listPublishedArticles(),
            [],
        )
    ).slice(0, limit);
    if (posts.length === 0) return null;
    return (
        <section>
            <h3>Thoughts & Philosophy</h3>
            <ul className="list-none pl-0">
                {posts.map((p) => (
                    <li key={p.id}>
                        <Link href={`/writing/${p.slug}`}>{p.title}</Link>
                        {p.summary ? (
                            <div className="text-sm">{p.summary}</div>
                        ) : null}
                    </li>
                ))}
            </ul>
        </section>
    );
}
