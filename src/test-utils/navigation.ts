import { useMemo, useSyncExternalStore } from 'react';

/**
 * A test double for `next/navigation`'s URL hooks. Next's own
 * `useSearchParams` follows `history.pushState`/`replaceState`; this one does
 * too, so a component that keeps its view in the URL (#195) re-renders in a
 * test exactly as in the browser.
 *
 *     vi.mock('next/navigation', async () => ({
 *         ...(await import('@/test-utils/navigation')).urlHooks,
 *         useRouter: () => ({ push }),
 *     }));
 */

const EVENT = 'test:navigate';
let patched = false;

function followHistory() {
    if (patched) return;
    patched = true;
    for (const method of ['pushState', 'replaceState'] as const) {
        const original = window.history[method].bind(window.history);
        window.history[method] = (
            ...args: Parameters<History['pushState']>
        ) => {
            original(...args);
            window.dispatchEvent(new Event(EVENT));
        };
    }
}

function subscribe(onChange: () => void) {
    window.addEventListener(EVENT, onChange);
    window.addEventListener('popstate', onChange);
    return () => {
        window.removeEventListener(EVENT, onChange);
        window.removeEventListener('popstate', onChange);
    };
}

function useSearchParams() {
    followHistory();
    const search = useSyncExternalStore(
        subscribe,
        () => window.location.search,
        () => '',
    );
    return useMemo(() => new URLSearchParams(search), [search]);
}

function usePathname() {
    followHistory();
    return useSyncExternalStore(
        subscribe,
        () => window.location.pathname,
        () => '/',
    );
}

export const urlHooks = { useSearchParams, usePathname };

/** Back to a clean URL between tests. */
export function resetUrl(path = '/') {
    window.history.replaceState(null, '', path);
}
