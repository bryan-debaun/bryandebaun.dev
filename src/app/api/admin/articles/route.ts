import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import type { CreateArticleRequest } from '@bryandebaun/mcp-client';
import { readJsonObject } from '@/lib/admin-api';
import {
    isSlugConflictError,
    revalidateArticlePaths,
} from '@/lib/admin-articles';
import { upstreamErrorResponse } from '@/lib/api-error';
import { requireAdmin } from '@/lib/auth-guard';
import {
    createArticle,
    listAdminArticles,
} from '@/lib/services/admin-articles';

/**
 * GET /api/admin/articles
 *
 * Lists ALL articles, drafts included. Drafts are returned because the
 * service sends the caller's Supabase JWT to the MCP server.
 */
export async function GET() {
    const guard = await requireAdmin();
    if (guard) return guard;

    try {
        return NextResponse.json({ articles: await listAdminArticles() });
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to list articles');
    }
}

/**
 * POST /api/admin/articles
 *
 * Creates an article. A duplicate slug comes back as a 400 field error so the
 * editor can show it inline. On success the public writing paths are
 * revalidated, so a newly published article appears without waiting out ISR.
 */
export async function POST(req: NextRequest) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const payload = await readJsonObject<CreateArticleRequest>(req);
    if (!payload) {
        return NextResponse.json(
            { fieldErrors: { form: 'Invalid JSON body.' } },
            { status: 400 },
        );
    }

    try {
        const created = await createArticle(payload);
        revalidateArticlePaths(revalidatePath, payload.slug);
        return NextResponse.json(created, { status: 201 });
    } catch (e) {
        if (isSlugConflictError(e)) {
            return NextResponse.json(
                { fieldErrors: { slug: 'That slug is already in use.' } },
                { status: 400 },
            );
        }
        return upstreamErrorResponse(e, 'Failed to create article');
    }
}
