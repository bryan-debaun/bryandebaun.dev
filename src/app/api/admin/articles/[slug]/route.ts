import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import type { UpdateArticleRequest } from '@bryandebaun/mcp-client';
import { readJsonObject } from '@/lib/admin-api';
import {
    isSlugConflictError,
    revalidateArticlePaths,
} from '@/lib/admin-articles';
import { upstreamErrorResponse } from '@/lib/api-error';
import { requireAdmin } from '@/lib/auth-guard';
import { deleteArticle, updateArticle } from '@/lib/services/admin-articles';

type RouteContext = {
    params: { slug: string } | Promise<{ slug: string }>;
};

/**
 * PUT /api/admin/articles/[slug]
 *
 * Updates an article: title, body, summary and tags, `status` changes
 * (publish/unpublish), `publishedAt`, and `newSlug` renames. On success the
 * public writing paths are revalidated, for both the old and new slug on a
 * rename, so publishing shows up immediately.
 */
export async function PUT(req: NextRequest, context: RouteContext) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const { slug } = await context.params;
    const payload = await readJsonObject<UpdateArticleRequest>(req);
    if (!payload) {
        return NextResponse.json(
            { fieldErrors: { form: 'Invalid JSON body.' } },
            { status: 400 },
        );
    }

    try {
        const updated = await updateArticle(slug, payload);
        revalidateArticlePaths(revalidatePath, payload.newSlug ?? slug, slug);
        return NextResponse.json(updated);
    } catch (e) {
        if (isSlugConflictError(e)) {
            return NextResponse.json(
                { fieldErrors: { slug: 'That slug is already in use.' } },
                { status: 400 },
            );
        }
        return upstreamErrorResponse(e, 'Failed to update article');
    }
}

/**
 * DELETE /api/admin/articles/[slug]
 *
 * Deletes an article and revalidates the public writing paths, so it leaves
 * the index and its page 404s.
 */
export async function DELETE(_req: NextRequest, context: RouteContext) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const { slug } = await context.params;
    try {
        await deleteArticle(slug);
        revalidateArticlePaths(revalidatePath, slug);
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to delete article');
    }
}
