import 'server-only';
import type {
    Article,
    CreateArticleRequest,
    ListArticlesResponse,
    UpdateArticleRequest,
} from '@bryandebaun/mcp-client';
import { ArticleReadStatus } from '@bryandebaun/mcp-client';
import { unstable_rethrow } from 'next/navigation';
import { adminApi } from '@/lib/admin-api';
import { unwrapApiResponse } from '@/lib/api-response';
import { logger } from '@/lib/logger';
import { isUpstreamNotFound, toUpstreamError } from '@/lib/upstream-error';

/**
 * Server-side admin articles: drafts included, writes as the signed-in admin
 * (#163). The `/api/admin/articles` routes and the admin edit page call these
 * after the admin guard. Public reads live in `services/articles.ts`.
 */

/**
 * A single article INCLUDING drafts, for the admin editor. Returns `null` when
 * the article does not exist (upstream 404); any other failure throws an
 * {@link UpstreamError}.
 */
export async function getAdminArticleBySlug(
    slug: string,
): Promise<Article | null> {
    try {
        const api = await adminApi();
        const res = await api.api.getArticle(slug, {
            status: ArticleReadStatus.All,
        });
        return unwrapApiResponse<Article>(res) ?? null;
    } catch (e) {
        unstable_rethrow(e);
        if (isUpstreamNotFound(e)) return null;
        const err = toUpstreamError(`getAdminArticleBySlug(${slug})`, e);
        logger.error(err.message, e);
        throw err;
    }
}

/** Every article, drafts included. Errors propagate to the route. */
export async function listAdminArticles(): Promise<Article[]> {
    const api = await adminApi();
    const res = await api.api.listArticles({ status: ArticleReadStatus.All });
    return unwrapApiResponse<ListArticlesResponse>(res)?.articles ?? [];
}

export async function createArticle(
    body: CreateArticleRequest,
): Promise<Article> {
    const api = await adminApi();
    return unwrapApiResponse<Article>(await api.api.createArticle(body));
}

export async function updateArticle(
    slug: string,
    body: UpdateArticleRequest,
): Promise<Article> {
    const api = await adminApi();
    return unwrapApiResponse<Article>(await api.api.updateArticle(slug, body));
}

export async function deleteArticle(slug: string): Promise<void> {
    const api = await adminApi();
    await api.api.deleteArticle(slug);
}
