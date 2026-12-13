/**
 * Where to send someone after they sign in (#196).
 *
 * A `next` value arrives from the query string, so it is attacker-controlled:
 * left unchecked, `/login?next=//evil.example` is an open redirect. Only a
 * same-origin path survives {@link safeReturnTo}; anything else becomes the
 * fallback.
 */

/** Pages that would loop if we returned to them after signing in. */
const NO_RETURN = ['/login', '/register'];

const BASE = 'http://return-to.invalid';

/**
 * `value` when it is a path on this site, otherwise `fallback`. The result is
 * normalised (path, query and fragment only), so it can be handed straight to
 * `router.push`, `redirect` or `new URL(result, origin)`.
 */
export function safeReturnTo(value: unknown, fallback = '/'): string {
    if (typeof value !== 'string' || value.length > 2048) return fallback;
    // A path, not a scheme or a protocol-relative URL (`//host`, `/\host`).
    if (!value.startsWith('/') || value[1] === '/' || value.includes('\\')) {
        return fallback;
    }
    // Control characters can smuggle a second URL past a naive prefix check.
    if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;

    let url: URL;
    try {
        url = new URL(value, BASE);
    } catch {
        return fallback;
    }
    if (url.origin !== BASE) return fallback;
    if (
        NO_RETURN.some(
            (p) => url.pathname === p || url.pathname.startsWith(`${p}/`),
        )
    ) {
        return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
}

/** The first value of a Next `searchParams` entry. */
export function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

function withNext(page: string, returnTo: string | null | undefined) {
    const next = safeReturnTo(returnTo);
    return next === '/' ? page : `${page}?next=${encodeURIComponent(next)}`;
}

/** The sign-in page, coming back to `returnTo` afterwards. */
export function loginHref(returnTo?: string | null) {
    return withNext('/login', returnTo);
}

/** The registration page, carrying `returnTo` through to sign-in. */
export function registerHref(returnTo?: string | null) {
    return withNext('/register', returnTo);
}
