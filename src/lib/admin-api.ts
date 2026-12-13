import 'server-only';
import type { NextRequest } from 'next/server';
import { createApi } from '@/lib/mcp';
import { createClient } from '@/lib/supabase/server';

/**
 * Shared pieces of the admin write path: page or hook → `/api/admin/*` route →
 * a server-only service → this client → the MCP server.
 */

export type McpApi = ReturnType<typeof createApi>;

/**
 * An MCP client acting as the signed-in admin: their Supabase JWT, with the
 * gateway key moved to `X-Mcp-Api-Key`. Admin writes and draft reads need the
 * JWT. Call it only behind `requireAdmin()` or `requireAdminPage()`.
 */
export async function adminApi(): Promise<McpApi> {
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();
    return createApi(session?.access_token);
}

/**
 * The request body as a JSON object, or `null` when it is missing, invalid or
 * not an object. `T` is the request type the route forwards: the shape is not
 * checked here, because the MCP server validates it.
 */
export async function readJsonObject<
    T extends object = Record<string, unknown>,
>(req: NextRequest): Promise<T | null> {
    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return null;
    }
    return typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as T)
        : null;
}
