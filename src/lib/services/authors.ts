import type {
    AuthorWithBooks,
    ListAuthorsResponse,
} from '@bryandebaun/mcp-client';
import { unstable_rethrow } from 'next/navigation';
import { fetchWithFallback } from '@/lib/server-fetch';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { looksLikeHtmlPayload } from '@/lib/mcp-proxy';
import { logger } from '@/lib/logger';
import { isUpstreamNotFound, UpstreamError } from '@/lib/upstream-error';

/**
 * Get Supabase access token for authenticated requests
 * Only call this from server-side code
 */
async function getSupabaseToken(): Promise<string | undefined> {
    try {
        // Dynamic import to avoid bundling server-only code in client
        const { createClient } = await import('@/lib/supabase/server');
        const supabase = await createClient();
        const {
            data: { session },
        } = await supabase.auth.getSession();
        return session?.access_token;
    } catch (error) {
        // `cookies()` signals dynamic rendering by throwing; never swallow that.
        unstable_rethrow(error);
        logger.error('Failed to get Supabase session', error);
        return undefined;
    }
}

/**
 * List all authors. An empty array means there are no authors; any upstream
 * failure throws an {@link UpstreamError} (issue #164).
 */
export async function listAuthors(): Promise<AuthorWithBooks[]> {
    // Prefer direct MCP client call when MCP_BASE_URL is configured
    if (typeof window === 'undefined' && process.env.MCP_BASE_URL) {
        try {
            const token = await getSupabaseToken();
            const api = createApi(token);
            const res = await api.api.listAuthors();
            const payload = unwrapApiResponse<ListAuthorsResponse>(res);

            if (await looksLikeHtmlPayload(payload)) {
                throw new UpstreamError('listAuthors', {
                    reason: 'upstream returned HTML',
                });
            }

            return payload?.authors ?? [];
        } catch (e) {
            unstable_rethrow(e);
            logger.warn(
                'listAuthors direct MCP call failed; falling back to proxy',
                e,
            );
            // Fall through to the proxy route below.
        }
    }

    // Default: call proxy route for same-origin requests
    const res = await fetchWithFallback('/api/mcp/authors', {
        cache: 'no-store',
    });
    if (!res.ok) {
        const err = new UpstreamError('listAuthors', { status: res.status });
        logger.error(err.message);
        throw err;
    }
    const payload = await res.json();
    return payload?.authors ?? [];
}

/**
 * Fetch one author. `null` means the MCP server answered 404 (no such author);
 * any other failure throws an {@link UpstreamError}.
 */
export async function getAuthorById(
    id: number,
): Promise<AuthorWithBooks | null> {
    // Prefer direct MCP client call when MCP_BASE_URL is configured
    if (typeof window === 'undefined' && process.env.MCP_BASE_URL) {
        try {
            const token = await getSupabaseToken();
            const api = createApi(token);
            const res = await api.api.getAuthor(id);
            const payload = unwrapApiResponse<AuthorWithBooks>(res);

            if (await looksLikeHtmlPayload(payload)) {
                throw new UpstreamError(`getAuthorById(${id})`, {
                    reason: 'upstream returned HTML',
                });
            }

            return payload ?? null;
        } catch (e) {
            unstable_rethrow(e);
            if (isUpstreamNotFound(e)) return null;
            logger.warn(
                `getAuthorById(${id}) direct MCP call failed; falling back to proxy`,
                e,
            );
            // Fall through to the proxy route below.
        }
    }

    // Default: call proxy route
    const res = await fetchWithFallback(`/api/mcp/authors/${id}`);
    if (res.status === 404) return null;
    if (!res.ok) {
        const err = new UpstreamError(`getAuthorById(${id})`, {
            status: res.status,
        });
        logger.error(err.message);
        throw err;
    }
    const author = await res.json();
    return author ?? null;
}
