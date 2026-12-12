import { type APIRequestContext, type APIResponse, mergeTests } from '@playwright/test';
import { test as bdd } from 'playwright-bdd';
import { MCP_REQ_TIMEOUT, test as integration } from '../../tests/integration/fixtures/auth';

/**
 * The feature steps reuse the integration suite's auth fixtures (issue #84):
 * `anonRequest` (no session), and `userRequest` / `adminRequest` (real
 * non-admin and admin Supabase sessions, worker-scoped). playwright-bdd needs
 * its own base `test`, so the two are merged. `exchange` is the one addition:
 * a per-scenario slot the When step fills and the Then steps read.
 */
export interface Exchange {
    response?: APIResponse;
}

export const test = mergeTests(bdd, integration).extend<{ exchange: Exchange }>({
    exchange: async ({}, use) => {
        await use({});
    },
});

/**
 * An API request whose outcome is decided by a guard. The dummy body is fine:
 * every guarded handler checks the caller before it parses anything. The MCP
 * timeout covers the admin GETs, which do reach the (possibly cold) MCP server.
 */
export async function send(
    context: APIRequestContext,
    method: string,
    path: string,
    headers: Record<string, string> = {},
): Promise<APIResponse> {
    return context.fetch(path, {
        method,
        headers,
        data: method === 'GET' || method === 'DELETE' ? undefined : { title: 'should-be-rejected' },
        failOnStatusCode: false,
        timeout: MCP_REQ_TIMEOUT,
    });
}

/** A page load that reports a redirect instead of following it. */
export async function open(context: APIRequestContext, path: string): Promise<APIResponse> {
    return context.get(path, { maxRedirects: 0, failOnStatusCode: false, timeout: MCP_REQ_TIMEOUT });
}
