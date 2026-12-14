'use client';

import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether a page is loading (#200), for cues such as the header's wolf. Two
 * things count:
 *
 * - A navigation under way: a click on a link starts it (`NavigationWatcher`),
 *   as does code that navigates itself (`startNavigation`); the URL changing
 *   ends it. One that never lands (a failed fetch, a cancelled click) ends on
 *   its own after `GIVE_UP_MS`, so the cue can't run forever.
 * - A loading placeholder on screen (`holdLoading`). Next shows a route's
 *   `loading.tsx` and changes the URL at once, often before the data is in,
 *   so the URL alone would end the cue as the wait begins.
 */

export const GIVE_UP_MS = 20_000;

let pending = false;
let holds = 0;
let giveUp: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: boolean) {
    clearTimeout(giveUp);
    if (next) giveUp = setTimeout(() => set(false), GIVE_UP_MS);
    if (pending === next) return;
    pending = next;
    notify();
}

function notify() {
    for (const listener of listeners) listener();
}

/** A loading placeholder is showing; call the returned function when it goes. */
export function holdLoading(): () => void {
    holds += 1;
    notify();
    let released = false;
    return () => {
        if (released) return;
        released = true;
        holds -= 1;
        notify();
    };
}

const loading = () => pending || holds > 0;

/** A navigation has started: call just before `router.push`. */
export const startNavigation = () => set(true);

/** The navigation has landed (or was abandoned). */
export const endNavigation = () => set(false);

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** True while a navigation is under way or a placeholder is showing. */
export function useNavigationPending(): boolean {
    return useSyncExternalStore(subscribe, loading, () => false);
}

/** Holds the loading cue for as long as it is mounted. */
export function useHoldLoading() {
    useEffect(() => holdLoading(), []);
}
