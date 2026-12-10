import type { Article, ListArticlesResponse } from '@bryandebaun/mcp-client';
import { ArticleReadStatus, ArticleStatus } from '@bryandebaun/mcp-client';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { looksLikeHtmlPayload } from '@/lib/mcp-proxy';
import { logger } from '@/lib/logger';
import {
    isUpstreamNotFound,
    toUpstreamError,
    UpstreamError,
} from '@/lib/upstream-error';

export type { Article } from '@bryandebaun/mcp-client';

/**
 * List published articles from the MCP Articles API.
 *
 * Public reads MUST request `published` only — drafts require an admin JWT and
 * must never be exposed on public pages, the sitemap, or the RSS feed.
 *
 * An empty list means nothing is published. Any upstream failure throws an
 * {@link UpstreamError} (issue #164); prerendered callers decide what a
 * build-time outage renders via `withBuildFallback` (`src/lib/build-phase.ts`).
 */
export async function listPublishedArticles(): Promise<Article[]> {
    try {
        const api = createApi();
        const res = await api.api.listArticles({
            status: ArticleReadStatus.Published,
        });
        const payload = unwrapApiResponse<ListArticlesResponse>(res);

        if (await looksLikeHtmlPayload(payload)) {
            throw new UpstreamError('listPublishedArticles', {
                reason: 'upstream returned HTML',
            });
        }

        return payload?.articles ?? [];
    } catch (e) {
        const err = toUpstreamError('listPublishedArticles', e);
        logger.error(err.message, e);
        throw err;
    }
}

/**
 * List the most-recent published articles, newest first.
 *
 * Sorts {@link listPublishedArticles} by `publishedAt` descending; articles
 * without a `publishedAt` are treated as oldest and sorted last. Returns at
 * most `limit` articles (default 5). Pure aside from the underlying fetch.
 */
export async function listRecentPublishedArticles(
    limit = 5,
): Promise<Article[]> {
    const articles = await listPublishedArticles();
    const sorted = [...articles].sort((a, b) => {
        const aTime = a.publishedAt ? Date.parse(a.publishedAt) : Number.NaN;
        const bTime = b.publishedAt ? Date.parse(b.publishedAt) : Number.NaN;
        const aValid = !Number.isNaN(aTime);
        const bValid = !Number.isNaN(bTime);
        if (aValid && bValid) return bTime - aTime;
        if (aValid) return -1;
        if (bValid) return 1;
        return 0;
    });
    return sorted.slice(0, limit);
}

/**
 * Fetch a single published article by slug. Returns `null` when the article is
 * missing (upstream 404) or not published — callers should render a not-found
 * state in that case. Any other upstream failure throws an {@link UpstreamError}.
 */
export async function getArticleBySlug(slug: string): Promise<Article | null> {
    try {
        const api = createApi();
        const res = await api.api.getArticle(slug, {
            status: ArticleReadStatus.Published,
        });
        const payload = unwrapApiResponse<Article>(res);

        if (await looksLikeHtmlPayload(payload)) {
            throw new UpstreamError(`getArticleBySlug(${slug})`, {
                reason: 'upstream returned HTML',
            });
        }

        // Defensive: never surface a non-published article on the public path,
        // even if an upstream bug returned one.
        if (payload?.status !== ArticleStatus.Published) {
            return null;
        }

        return payload;
    } catch (e) {
        if (isUpstreamNotFound(e)) return null;
        const err = toUpstreamError(`getArticleBySlug(${slug})`, e);
        logger.error(err.message, e);
        throw err;
    }
}
