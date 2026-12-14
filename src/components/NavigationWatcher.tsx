'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { endNavigation, startNavigation } from '@/lib/navigation-pending';

/**
 * Feeds the navigation-pending store (#200). A plain left click on a link to
 * another page of this site starts a navigation; so does Back or Forward.
 * The path or query changing ends it. Renders nothing.
 *
 * Next's `<Link>` cancels the browser's own navigation, so the click can't be
 * judged by `defaultPrevented`: this looks at the link itself instead.
 */
export function navigatesAway(event: MouseEvent, here: URL): boolean {
    if (event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return false;
    }
    const target = event.target;
    if (!(target instanceof Element)) return false;
    const link = target.closest('a[href]');
    if (!(link instanceof HTMLAnchorElement)) return false;
    if (link.target && link.target !== '_self') return false;
    if (link.hasAttribute('download')) return false;
    let to: URL;
    try {
        to = new URL(link.getAttribute('href') ?? '', here);
    } catch {
        return false;
    }
    if (to.origin !== here.origin) return false;
    // Only the hash differs (or nothing): the page stays.
    return to.pathname !== here.pathname || to.search !== here.search;
}

export default function NavigationWatcher() {
    const pathname = usePathname();
    const search = useSearchParams()?.toString();

    useEffect(() => {
        function onClick(event: MouseEvent) {
            if (navigatesAway(event, new URL(window.location.href))) {
                startNavigation();
            }
        }
        // Capture: runs before Next's Link handler, whatever it does.
        document.addEventListener('click', onClick, true);
        window.addEventListener('popstate', startNavigation);
        return () => {
            document.removeEventListener('click', onClick, true);
            window.removeEventListener('popstate', startNavigation);
        };
    }, []);

    // biome-ignore lint/correctness/useExhaustiveDependencies: the URL changing is the signal.
    useEffect(() => {
        endNavigation();
    }, [pathname, search]);

    return null;
}
