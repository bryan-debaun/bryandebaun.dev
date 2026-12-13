import { describe, expect, it } from 'vitest';
import {
    firstParam,
    loginHref,
    registerHref,
    safeReturnTo,
} from '@/lib/return-to';

describe('safeReturnTo', () => {
    it.each([
        ['/', '/'],
        ['/media', '/media'],
        ['/media?tab=games', '/media?tab=games'],
        ['/books/12#rating', '/books/12#rating'],
        ['/admin/articles/hello/edit', '/admin/articles/hello/edit'],
        ['/reset-password', '/reset-password'],
    ])('keeps the site path %s', (value, expected) => {
        expect(safeReturnTo(value)).toBe(expected);
    });

    it.each([
        ['another site', 'https://evil.example/'],
        ['a protocol-relative URL', '//evil.example/x'],
        ['a backslash host', '/\\evil.example'],
        ['a backslash anywhere', '/media\\..\\x'],
        ['a scheme', 'javascript:alert(1)'],
        ['a relative path', 'media'],
        ['a tab smuggled into the host', '/\t/evil.example'],
        ['a newline', '/media\n//evil.example'],
        ['the login page (a loop)', '/login'],
        ['the login page with a query', '/login?next=%2F'],
        ['the register page', '/register'],
        ['an empty string', ''],
        ['nothing', undefined],
        ['null', null],
        ['a non-string', 42],
        ['something absurdly long', `/${'a'.repeat(3000)}`],
    ])('refuses %s', (_label, value) => {
        expect(safeReturnTo(value)).toBe('/');
    });

    it('uses the given fallback', () => {
        expect(safeReturnTo('//evil.example', '/admin')).toBe('/admin');
    });

    it('keeps a page whose name only starts like an auth page', () => {
        expect(safeReturnTo('/login-help')).toBe('/login-help');
    });
});

describe('loginHref and registerHref', () => {
    it('carry the page to come back to', () => {
        expect(loginHref('/media?tab=games')).toBe(
            '/login?next=%2Fmedia%3Ftab%3Dgames',
        );
        expect(registerHref('/resume')).toBe('/register?next=%2Fresume');
    });

    it('stay bare for home, nothing, or a page that cannot be returned to', () => {
        expect(loginHref('/')).toBe('/login');
        expect(loginHref(null)).toBe('/login');
        expect(loginHref(undefined)).toBe('/login');
        expect(loginHref('/login')).toBe('/login');
        expect(registerHref('//evil.example')).toBe('/register');
    });
});

describe('firstParam', () => {
    it('takes the first of a repeated param', () => {
        expect(firstParam(['a', 'b'])).toBe('a');
        expect(firstParam('a')).toBe('a');
        expect(firstParam(undefined)).toBeUndefined();
    });
});
