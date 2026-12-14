import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { ADMIN_PATH_HEADER } from '@/lib/admin-path';
import { requireAdminPage } from '@/lib/auth-guard';
import { safeReturnTo } from '@/lib/return-to';

/**
 * Guards every /admin page before anything streams.
 *
 * The admin pages have `loading.tsx` skeletons, so their responses start
 * streaming with status 200 before the page renders, and a `redirect()` thrown
 * from a page arrives inside that stream instead of as a 307. This layout sits
 * above every admin loading boundary, so its redirect keeps the real status
 * (features/admin-pages.feature).
 *
 * That only holds while no `loading.tsx` sits directly in src/app/admin: a
 * segment's own loading boundary also wraps its layout. The dashboard's
 * skeleton lives in the `(dashboard)` route group for that reason, and
 * __tests__/layout.test.tsx fails if one appears here.
 *
 * Each page still calls requireAdminPage itself, as a second layer and to get
 * the user.
 */
export default async function AdminLayout({
    children,
}: {
    children: ReactNode;
}) {
    const requested = (await headers()).get(ADMIN_PATH_HEADER);
    await requireAdminPage(safeReturnTo(requested, '/admin'));
    return children;
}
