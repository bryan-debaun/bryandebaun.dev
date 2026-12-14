import { existsSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdminPage = vi.fn();
let requestHeaders = new Headers();

vi.mock('@/lib/auth-guard', () => ({
    requireAdminPage: (...args: unknown[]) => requireAdminPage(...args),
}));
vi.mock('next/headers', () => ({
    headers: async () => requestHeaders,
}));

import AdminLayout from '../layout';

describe('AdminLayout guard', () => {
    beforeEach(() => {
        requireAdminPage.mockReset();
        requestHeaders = new Headers();
    });

    it('guards with the requested admin path, so login comes back to it', async () => {
        requestHeaders.set('x-admin-path', '/admin/articles/new');
        const out = await AdminLayout({ children: 'page' });
        expect(requireAdminPage).toHaveBeenCalledWith('/admin/articles/new');
        expect(out).toBe('page');
    });

    it('falls back to /admin when the header is missing', async () => {
        await AdminLayout({ children: null });
        expect(requireAdminPage).toHaveBeenCalledWith('/admin');
    });

    it('never passes an off-site return path on', async () => {
        requestHeaders.set('x-admin-path', '//evil.example');
        await AdminLayout({ children: null });
        expect(requireAdminPage).toHaveBeenCalledWith('/admin');
    });

    it('renders nothing when the guard redirects', async () => {
        requireAdminPage.mockRejectedValue(new Error('NEXT_REDIRECT'));
        await expect(AdminLayout({ children: 'page' })).rejects.toThrow(
            'NEXT_REDIRECT',
        );
    });
});

describe('admin loading boundaries', () => {
    it('keeps loading.tsx out of src/app/admin itself', () => {
        // A loading.tsx here would wrap the layout too, so the guard's redirect
        // would stream as a 200. Put skeletons in a child segment or route
        // group, as (dashboard)/loading.tsx does.
        const file = path.resolve(process.cwd(), 'src/app/admin/loading.tsx');
        expect(existsSync(file)).toBe(false);
    });
});
