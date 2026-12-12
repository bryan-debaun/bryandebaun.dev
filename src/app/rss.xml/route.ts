import { listPublishedArticles } from '@/lib/services/articles';
import { generateRSS } from '@/lib/rss';
import { withBuildFallback } from '@/lib/build-phase';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bryandebaun.dev';

// ISR: refresh the feed on the same cadence as the writing pages.
export const revalidate = 300;

/**
 * RSS feed for published writing articles, sourced from the MCP Articles
 * API. The API returns only `published` articles for unauthenticated reads, so
 * no private filtering is required.
 *
 * An MCP failure at revalidation time throws, so the last good feed keeps being
 * served instead of an empty one; only `next build` falls back to an empty feed.
 */
export async function GET(): Promise<Response> {
    const articles = await withBuildFallback(
        'rss.xml',
        () => listPublishedArticles(),
        [],
    );
    const items = articles.map((article) => ({
        title: article.title,
        slug: `writing/${article.slug}`,
    }));

    const xml = generateRSS(SITE_URL, items);

    return new Response(xml, {
        headers: {
            'Content-Type': 'application/xml',
        },
    });
}
