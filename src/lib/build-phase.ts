import { unstable_rethrow } from 'next/navigation';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { logger } from '@/lib/logger';

/** True while `next build` is prerendering pages (not at request or revalidation time). */
export function isBuildPhase(): boolean {
    return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
}

/**
 * Load MCP data for a page that is prerendered at build time (ISR / static),
 * without making the build depend on the MCP server being reachable.
 *
 * - **At request or revalidation time** (and in `next dev`) a failure is
 *   rethrown. A request-time render then shows the route's `error.tsx`; a
 *   failed ISR revalidation keeps serving the last good page.
 * - **During `next build`** a failure is logged as a warning and `fallback` is
 *   returned, so builds without MCP access (Dependabot PRs have no
 *   `MCP_API_KEY`, local builds have no `.env`) still succeed. The fallback is
 *   what gets prerendered, so only use this on routes that revalidate: the
 *   first revalidation after deploy replaces it with real data.
 *
 * Next.js control-flow errors (dynamic-usage bailouts, `notFound()`,
 * redirects) are always rethrown so this never turns a dynamic route static.
 */
export async function withBuildFallback<T>(
    operation: string,
    load: () => Promise<T>,
    fallback: T,
): Promise<T> {
    try {
        return await load();
    } catch (err) {
        unstable_rethrow(err);
        if (!isBuildPhase()) throw err;
        logger.warn(
            `${operation}: MCP unavailable during next build; prerendering the fallback until the first revalidation`,
            { error: err instanceof Error ? err.message : String(err) },
        );
        return fallback;
    }
}
