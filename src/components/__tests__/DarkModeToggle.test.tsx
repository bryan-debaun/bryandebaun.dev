import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTheme } from '@/lib/use-theme';
import DarkModeToggle from '../DarkModeToggle';

const html = document.documentElement;

beforeEach(() => {
    window.localStorage.clear();
    html.classList.remove('dark', 'light');
});

afterEach(() => {
    vi.unstubAllGlobals();
    // @ts-expect-error: test-only cleanup of the stubbed API
    delete document.startViewTransition;
});

describe('DarkModeToggle', () => {
    it('reads the theme the pre-paint script set on <html>', () => {
        html.classList.add('dark');
        render(<DarkModeToggle />);
        const toggle = screen.getByRole('switch', { name: 'Dark mode' });
        expect(toggle).toHaveAttribute('aria-checked', 'true');
        expect(toggle).toHaveAttribute('title', 'Switch to light mode');
    });

    it('switches the theme, and remembers the choice', async () => {
        const user = userEvent.setup();
        html.classList.add('light');
        render(<DarkModeToggle />);
        const toggle = screen.getByRole('switch', { name: 'Dark mode' });
        expect(toggle).toHaveAttribute('aria-checked', 'false');

        await user.click(toggle);
        expect(html.classList.contains('dark')).toBe(true);
        expect(html.classList.contains('light')).toBe(false);
        expect(window.localStorage.getItem('theme')).toBe('dark');
        await waitFor(() =>
            expect(toggle).toHaveAttribute('aria-checked', 'true'),
        );

        await user.click(toggle);
        expect(html.classList.contains('light')).toBe(true);
        expect(window.localStorage.getItem('theme')).toBe('light');
        await waitFor(() =>
            expect(toggle).toHaveAttribute('aria-checked', 'false'),
        );
    });

    it('keeps every instance in step (the header renders two)', async () => {
        const user = userEvent.setup();
        render(
            <>
                <DarkModeToggle />
                <DarkModeToggle />
            </>,
        );
        const [desktop, mobile] = screen.getAllByRole('switch');
        await user.click(desktop);
        await waitFor(() =>
            expect(mobile).toHaveAttribute('aria-checked', 'true'),
        );
    });

    it('follows a theme change made elsewhere', async () => {
        render(<DarkModeToggle />);
        const toggle = screen.getByRole('switch');
        act(() => {
            html.classList.add('dark');
        });
        await waitFor(() =>
            expect(toggle).toHaveAttribute('aria-checked', 'true'),
        );
    });
});

describe('setTheme', () => {
    function stubViewTransitions() {
        const startViewTransition = vi.fn((update: () => void) => {
            update();
            return { ready: Promise.resolve() };
        });
        Object.assign(document, { startViewTransition });
        html.animate = vi.fn() as unknown as typeof html.animate;
        return startViewTransition;
    }

    function prefersReducedMotion(reduce: boolean) {
        vi.stubGlobal(
            'matchMedia',
            vi.fn(() => ({ matches: reduce })),
        );
    }

    it('reveals the new theme from the given point', async () => {
        const start = stubViewTransitions();
        prefersReducedMotion(false);
        setTheme(true, { revealFrom: { x: 10, y: 20 } });
        expect(start).toHaveBeenCalledOnce();
        expect(html.classList.contains('dark')).toBe(true);
        await Promise.resolve();
        expect(html.animate).toHaveBeenCalledWith(
            expect.objectContaining({
                clipPath: [
                    'circle(0px at 10px 20px)',
                    expect.stringMatching(
                        /^circle\(\d+(\.\d+)?px at 10px 20px\)$/,
                    ),
                ],
            }),
            expect.objectContaining({
                pseudoElement: '::view-transition-new(root)',
            }),
        );
    });

    it('switches instantly for visitors who prefer reduced motion', () => {
        const start = stubViewTransitions();
        prefersReducedMotion(true);
        setTheme(true, { revealFrom: { x: 10, y: 20 } });
        expect(start).not.toHaveBeenCalled();
        expect(html.classList.contains('dark')).toBe(true);
    });

    it('switches instantly where View Transitions are unsupported', () => {
        prefersReducedMotion(false);
        setTheme(true, { revealFrom: { x: 10, y: 20 } });
        expect(html.classList.contains('dark')).toBe(true);
    });

    it('still switches when storage is blocked', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
            throw new Error('blocked');
        });
        setTheme(true);
        expect(html.classList.contains('dark')).toBe(true);
    });
});
