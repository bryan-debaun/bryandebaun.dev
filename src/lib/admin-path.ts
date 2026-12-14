/**
 * The request header that carries the requested /admin path to the admin
 * layout. A layout isn't told its URL, but it needs one for the login
 * redirect's `?next=`. `src/proxy.ts` sets this header on every /admin
 * request and overwrites any value the client sent.
 */
export const ADMIN_PATH_HEADER = 'x-admin-path';
