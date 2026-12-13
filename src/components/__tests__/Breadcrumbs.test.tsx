import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const back = vi.fn();
const push = vi.fn();
let pathname = '/media';
vi.mock('next/navigation', () => ({
    useRouter: () => ({ back, push, prefetch: vi.fn(), replace: vi.fn() }),
    usePathname: () => pathname,
}));

import Breadcrumbs, { mediaTrail } from '../Breadcrumbs';
import NavigationTracker, {
    resetNavigationTracker,
} from '../NavigationTracker';
import { VISITS_KEY } from '@/lib/navigation';

const realHistory = window.history;

function historyLength(length: number) {
    Object.defineProperty(window, 'history', {
        value: { ...realHistory, length },
        configurable: true,
    });
}

function referrer(value: string) {
    Object.defineProperty(document, 'referrer', {
        value,
        configurable: true,
    });
}

/** Show `path` as the tracker would see it. */
function show(path: string) {
    pathname = path;
    const { unmount } = render(<NavigationTracker />);
    unmount();
}

beforeEach(() => {
    sessionStorage.clear();
    resetNavigationTracker();
    referrer('');
});

afterEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'history', {
        value: realHistory,
        configurable: true,
    });
});

describe('Breadcrumbs', () => {
    it('is a labelled trail ending in the current page', () => {
        render(
            <Breadcrumbs
                trail={mediaTrail('movies', 'Movies')}
                current="Dune"
            />,
        );
        const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
        const links = nav.querySelectorAll('a');
        expect([...links].map((a) => a.getAttribute('href'))).toEqual([
            '/media',
            '/media?tab=movies',
        ]);
        const current = screen.getByText('Dune');
        expect(current).toHaveAttribute('aria-current', 'page');
        expect(current.closest('a')).toBeNull();
    });
});

describe('ReturnLink, through the breadcrumbs (#196)', () => {
    function renderTrail() {
        render(
            <Breadcrumbs
                trail={mediaTrail('movies', 'Movies')}
                current="Dune"
            />,
        );
        return screen.getByRole('link', { name: 'Movies' });
    }

    function clickMovies(init?: MouseEventInit) {
        fireEvent.click(renderTrail(), init);
    }

    it('goes Back when the visitor came from the list', () => {
        show('/media');
        show('/movies/3');
        historyLength(3);
        clickMovies();
        expect(back).toHaveBeenCalledTimes(1);
    });

    it('is a plain link when the visitor arrived from another site', () => {
        referrer('https://www.google.com/');
        show('/movies/3');
        historyLength(3);
        clickMovies();
        expect(back).not.toHaveBeenCalled();
    });

    it('is a plain link when the visitor came from a different page', () => {
        show('/');
        show('/movies/3');
        historyLength(3);
        clickMovies();
        expect(back).not.toHaveBeenCalled();
    });

    it('is a plain link in a fresh tab', () => {
        show('/media');
        show('/movies/3');
        historyLength(1);
        clickMovies();
        expect(back).not.toHaveBeenCalled();
    });

    it('leaves modified clicks (new tab, new window) to the browser', () => {
        show('/media');
        show('/movies/3');
        historyLength(3);
        const link = renderTrail();
        for (const init of [
            { ctrlKey: true },
            { metaKey: true },
            { shiftKey: true },
            { button: 1 },
        ]) {
            fireEvent.click(link, init);
        }
        expect(back).not.toHaveBeenCalled();
    });
});

describe('NavigationTracker', () => {
    it('records the previous in-site page in session storage', () => {
        show('/media');
        show('/movies/3');
        expect(JSON.parse(sessionStorage.getItem(VISITS_KEY)!)).toEqual({
            previous: '/media',
            current: '/movies/3',
        });
    });

    it('counts a first load from this site as in-site', () => {
        sessionStorage.setItem(
            VISITS_KEY,
            JSON.stringify({ previous: null, current: '/media' }),
        );
        referrer(`${window.location.origin}/media`);
        show('/movies/3');
        expect(JSON.parse(sessionStorage.getItem(VISITS_KEY)!)).toEqual({
            previous: '/media',
            current: '/movies/3',
        });
    });
});
