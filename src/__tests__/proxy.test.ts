import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from '../proxy';

function forwarded(res: Response, name: string): string | null {
    // NextResponse.next({ request: { headers } }) passes request headers on
    // as x-middleware-request-<name>.
    return res.headers.get(`x-middleware-request-${name}`);
}

describe('proxy', () => {
    it('hands the requested admin path to the layout', () => {
        const res = proxy(
            new NextRequest('http://localhost/admin/articles/x/edit?tab=1'),
        );
        expect(forwarded(res, 'x-admin-path')).toBe('/admin/articles/x/edit');
    });

    it('overwrites a value the client sent', () => {
        const res = proxy(
            new NextRequest('http://localhost/admin/users', {
                headers: { 'x-admin-path': '//evil.example' },
            }),
        );
        expect(forwarded(res, 'x-admin-path')).toBe('/admin/users');
    });

    it('runs only on admin pages', () => {
        expect(config.matcher).toEqual(['/admin', '/admin/:path*']);
    });
});
