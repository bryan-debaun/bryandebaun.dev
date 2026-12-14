import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', async () => ({
    ...(await import('@/test-utils/navigation')).urlHooks,
}));

import Link from 'next/link';
import NavigationWatcher, { navigatesAway } from '../NavigationWatcher';
import { endNavigation, useNavigationPending } from '@/lib/navigation-pending';
import { resetUrl } from '@/test-utils/navigation';

function Probe() {
    return <p>{useNavigationPending() ? 'pending' : 'idle'}</p>;
}

const here = new URL('http://localhost/media?tab=books');

/** A click on a fresh link, with the given attributes and event options. */
function clickOn(attrs: Record<string, string>, init: MouseEventInit = {}) {
    const a = document.createElement('a');
    for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
    const span = document.createElement('span');
    a.appendChild(span);
    document.body.appendChild(a);
    const event = new MouseEvent('click', { button: 0, ...init });
    Object.defineProperty(event, 'target', { value: span });
    const result = navigatesAway(event, here);
    a.remove();
    return result;
}

describe('navigatesAway', () => {
    it('counts a plain click on a link to another page of the site', () => {
        expect(clickOn({ href: '/books/1' })).toBe(true);
        expect(clickOn({ href: '/media?tab=games' })).toBe(true);
    });

    it('ignores clicks that leave the page where it is', () => {
        expect(clickOn({ href: '/media?tab=books' })).toBe(false);
        expect(clickOn({ href: '/media?tab=books#top' })).toBe(false);
    });

    it('ignores new tabs, downloads, other sites and modified clicks', () => {
        expect(clickOn({ href: '/books/1', target: '_blank' })).toBe(false);
        expect(clickOn({ href: '/cv.pdf', download: '' })).toBe(false);
        expect(clickOn({ href: 'https://example.com/' })).toBe(false);
        expect(clickOn({ href: '/books/1' }, { metaKey: true })).toBe(false);
        expect(clickOn({ href: '/books/1' }, { button: 1 })).toBe(false);
    });
});

describe('NavigationWatcher', () => {
    beforeEach(() => resetUrl('/media'));
    afterEach(() => act(() => endNavigation()));

    it('starts on a link click and ends when the URL changes', () => {
        render(
            <>
                <NavigationWatcher />
                <Probe />
                <Link href="/books/1">A book</Link>
            </>,
        );
        const link = screen.getByRole('link', { name: 'A book' });
        // The test can't navigate, so stop the browser from trying.
        link.addEventListener('click', (e) => e.preventDefault());
        fireEvent.click(link);
        expect(screen.getByText('pending')).toBeTruthy();
        act(() => window.history.pushState(null, '', '/books/1'));
        expect(screen.getByText('idle')).toBeTruthy();
    });
});
