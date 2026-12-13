import { createMcpClient } from '@bryandebaun/mcp-client';
import { logger } from '@/lib/logger';
import { retryTransientReads } from '@/lib/mcp-retry';

/**
 * Create an MCP API client for this site.
 *
 * The published `@bryandebaun/mcp-client` owns the wire details: base-URL
 * normalisation (a trailing `/` or `/api` is tolerated) and the two-credential
 * auth rule (with a user JWT, the JWT takes `Authorization` and the gateway key
 * moves to `X-Mcp-Api-Key`; without one, the key takes `Authorization`). This
 * wrapper only supplies the site's environment-driven defaults.
 *
 * @param userToken - Optional Supabase JWT, for the admin endpoints.
 */
export function createApi(userToken?: string) {
    const baseURL = process.env.MCP_BASE_URL || 'https://bad-mcp.onrender.com';
    const apiKey = process.env.MCP_API_KEY;
    const headers: Record<string, string> = {};

    // DEV / DEBUG: log the resolved base URL and which credential is in play, and
    // tag requests with a non-sensitive header so upstream logs can correlate
    // preview/dev traffic. On with DEBUG_MCP=1, and by default outside production
    // unless DEBUG_MCP=0. Never logs the key itself.
    const debug =
        process.env.DEBUG_MCP === '1' ||
        (process.env.NODE_ENV !== 'production' &&
            process.env.DEBUG_MCP !== '0');
    if (debug) {
        logger.info('createApi', {
            baseURL,
            hasAuth: Boolean(userToken || apiKey),
            authType: userToken ? 'supabase' : 'api-key',
        });
        headers['X-Debug-MCP'] = process.env.DEBUG_MCP === '1' ? '1' : 'dev';
    }

    const client = createMcpClient({
        baseURL,
        apiKey,
        userToken,
        // Cloudflare-style bot mitigation is likelier to challenge a request with
        // no User-Agent; the client already sends `Accept: application/json`.
        userAgent: process.env.MCP_USER_AGENT || 'bryandebaun.dev',
        headers,
    });
    // A dropped connection or gateway error on a read gets one more try.
    retryTransientReads(client.instance);
    return client;
}
