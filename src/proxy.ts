import { type NextRequest, NextResponse } from 'next/server';
import { ADMIN_PATH_HEADER } from '@/lib/admin-path';

/**
 * Hands the requested path to the admin layout so its guard can send an
 * anonymous visitor to `/login?next=<this page>` (see
 * src/app/admin/layout.tsx). It sets the header on every request and replaces
 * anything the client sent, so the layout never reads a forged value. It makes
 * no auth decision itself.
 */
export function proxy(request: NextRequest) {
    const headers = new Headers(request.headers);
    headers.set(ADMIN_PATH_HEADER, request.nextUrl.pathname);
    return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
