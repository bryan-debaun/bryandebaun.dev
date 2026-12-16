import type { MetadataRoute } from 'next';
import { listPublishedArticles } from '@/lib/services/articles';
import { withBuildFallback } from '@/lib/build-phase';

/**
 * Base site URL. Mirrors the source used across the app (auth routes):
 * prefer NEXT_PUBLIC_SITE_URL, fall back to the canonical domain.
 */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bryandebaun.dev';

// Public, top-level static routes.
const STATIC_PATHS = [
    '', // home
    '/about',
    '/projects',
    '/lumisona',
    '/spotlight',
    '/writing',
    '/media',
    '/books',
    '/authors',
    '/ratings',
];

// Revalidate like /writing and /rss.xml, so new articles reach the sitemap
// without a deploy and a build without MCP access (static entries only) heals
// on the first revalidation. A failed revalidation keeps the last good sitemap.
export const revalidate = 300;

/**
 * App Router sitemap. Next renders this `MetadataRoute.Sitemap` array to XML.
 *
 * Writing entries are sourced from the MCP Articles API and are inherently
 * public-only (the API returns `published` articles for unauthenticated reads),
 * so no `publicOnly` filtering is needed here anymore.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
        url: `${SITE_URL}${path}`,
    }));

    const articles = await withBuildFallback(
        'sitemap',
        () => listPublishedArticles(),
        [],
    );
    const articleEntries: MetadataRoute.Sitemap = articles.map((article) => ({
        url: `${SITE_URL}/writing/${article.slug}`,
        lastModified: article.updatedAt
            ? new Date(article.updatedAt)
            : undefined,
    }));

    return [...staticEntries, ...articleEntries];
}
