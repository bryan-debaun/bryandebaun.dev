import type {
    BookWithAuthors,
    ListBooksResponse,
} from '@bryandebaun/mcp-client';
import { fetchWithFallback } from '@/lib/server-fetch';
import { createApi } from '@/lib/mcp';
import { unwrapApiResponse } from '@/lib/api-response';
import { looksLikeHtmlPayload } from '@/lib/mcp-proxy';
import { logger } from '@/lib/logger';
import { isUpstreamNotFound, UpstreamError } from '@/lib/upstream-error';

/**
 * List all books. An empty array means there are no books; any upstream
 * failure throws an {@link UpstreamError} (issue #164) so the page shows its
 * error state instead of an empty table.
 */
export async function listBooks(): Promise<BookWithAuthors[]> {
    // When running server-side, prefer a *direct* MCP client call only if an explicit
    // MCP_BASE_URL is configured. This prevents accidental calls to a production origin
    // (which can return Cloudflare HTML challenges) when running locally without env.
    if (typeof window === 'undefined' && process.env.MCP_BASE_URL) {
        try {
            // Use server-to-server API key — the user's Supabase JWT is for our own
            // backend auth and is not accepted by the MCP server.
            const api = createApi();
            const res = await api.api.listBooks();
            const payload = unwrapApiResponse<ListBooksResponse>(res);

            if (await looksLikeHtmlPayload(payload)) {
                throw new UpstreamError('listBooks', {
                    reason: 'upstream returned HTML',
                });
            }

            return payload?.books ?? [];
        } catch (e) {
            logger.warn(
                'listBooks direct MCP call failed; falling back to proxy',
                e,
            );
            // Fall through to the proxy route below.
        }
    }

    // Default: call our proxy route so requests always come from the same origin.
    const res = await fetchWithFallback('/api/mcp/books');
    if (!res.ok) {
        const err = new UpstreamError('listBooks', { status: res.status });
        logger.error(err.message);
        throw err;
    }
    const payload = await res.json();
    return payload?.books ?? [];
}

/**
 * Fetch one book. `null` means the MCP server answered 404 (no such book); any
 * other failure throws an {@link UpstreamError}.
 */
export async function getBookById(id: number): Promise<BookWithAuthors | null> {
    // Prefer direct MCP calls only when MCP_BASE_URL is explicitly configured.
    if (typeof window === 'undefined' && process.env.MCP_BASE_URL) {
        try {
            const api = createApi();
            const res = await api.api.getBook(id);
            const payload = unwrapApiResponse<BookWithAuthors>(res);

            if (await looksLikeHtmlPayload(payload)) {
                throw new UpstreamError(`getBookById(${id})`, {
                    reason: 'upstream returned HTML',
                });
            }

            return payload ?? null;
        } catch (e) {
            if (isUpstreamNotFound(e)) return null;
            logger.warn(
                `getBookById(${id}) direct MCP call failed; falling back to proxy`,
                e,
            );
            // Fall through to the proxy route below.
        }
    }

    const res = await fetchWithFallback(`/api/mcp/books/${id}`);
    if (res.status === 404) return null;
    if (!res.ok) {
        const err = new UpstreamError(`getBookById(${id})`, {
            status: res.status,
        });
        logger.error(err.message);
        throw err;
    }
    const book = await res.json();
    return book ?? null;
}
