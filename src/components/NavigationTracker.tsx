'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { readVisits, visit, writeVisits } from '@/lib/navigation';

/** True until the first page of this document load has been recorded. */
let firstLoad = true;

function sessionStore(): Storage | null {
    try {
        return window.sessionStorage;
    } catch {
        return null; // storage disabled
    }
}

function referrerIsSite() {
    try {
        return (
            document.referrer !== '' &&
            new URL(document.referrer).origin === window.location.origin
        );
    } catch {
        return false;
    }
}

/**
 * Records each path the site shows, so {@link ReturnLink} knows whether the
 * previous page was ours (#196). Renders nothing; mounted once in the layout.
 */
export default function NavigationTracker() {
    const pathname = usePathname();

    useEffect(() => {
        if (!pathname) return;
        const storage = sessionStore();
        if (!storage) return;
        writeVisits(
            storage,
            visit(readVisits(storage), pathname, {
                firstLoad,
                referrerIsSite: referrerIsSite(),
            }),
        );
        firstLoad = false;
    }, [pathname]);

    return null;
}

/** For tests: start over as if the document had just loaded. */
export function resetNavigationTracker() {
    firstLoad = true;
}
