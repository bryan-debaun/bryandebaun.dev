'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * The site theme as React state (#69). The source of truth is the class on
 * `<html>` (`dark` / `light`), which the pre-paint script in `theme.ts` sets
 * before hydration; this hook only observes it, so every toggle on the page
 * agrees without events or effects.
 */

function subscribe(onChange: () => void): () => void {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
    });
    return () => observer.disconnect();
}

const isDarkNow = () => document.documentElement.classList.contains('dark');
/** On the server the theme is unknown; toggles render their light state. */
const serverSnapshot = () => null;

function apply(isDark: boolean) {
    const el = document.documentElement;
    el.classList.toggle('dark', isDark);
    el.classList.toggle('light', !isDark);
    try {
        window.localStorage.setItem('theme', isDark ? 'dark' : 'light');
    } catch {
        /* storage blocked: the choice lasts for this page only */
    }
}

export interface SetThemeOptions {
    /**
     * Reveal the new theme as a circle growing from this point (viewport
     * pixels), using the View Transitions API. Skipped where unsupported and
     * when the visitor prefers reduced motion. The `::view-transition-*(root)`
     * rules in `globals.css` turn off the default cross-fade so the circle
     * shows.
     */
    revealFrom?: { x: number; y: number };
    /** Reveal duration in ms. */
    duration?: number;
}

export function setTheme(isDark: boolean, options: SetThemeOptions = {}) {
    const { revealFrom, duration = 550 } = options;
    const reduceMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
        false;
    if (!revealFrom || reduceMotion || !document.startViewTransition) {
        apply(isDark);
        return;
    }
    const { x, y } = revealFrom;
    const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
    );
    const transition = document.startViewTransition(() => apply(isDark));
    transition.ready
        .then(() => {
            document.documentElement.animate(
                {
                    clipPath: [
                        `circle(0px at ${x}px ${y}px)`,
                        `circle(${radius}px at ${x}px ${y}px)`,
                    ],
                },
                {
                    duration,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    pseudoElement: '::view-transition-new(root)',
                },
            );
        })
        .catch(() => {
            /* skipped transition: the theme is applied regardless */
        });
}

/** The centre of an element, for `revealFrom`. */
export function centreOf(el: Element): { x: number; y: number } {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * `isDark` is `null` until hydrated (the server can't know the theme).
 * `toggle` flips it, revealing from the clicked element when asked.
 */
export function useTheme() {
    const isDark = useSyncExternalStore(subscribe, isDarkNow, serverSnapshot);
    const toggle = useCallback(
        (
            from?: Element | null,
            options: Omit<SetThemeOptions, 'revealFrom'> = {},
        ) =>
            setTheme(!isDarkNow(), {
                ...options,
                revealFrom: from ? centreOf(from) : undefined,
            }),
        [],
    );
    return { isDark, toggle };
}
