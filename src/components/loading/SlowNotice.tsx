'use client';

import { useEffect, useState } from 'react';
import { useHoldLoading } from '@/lib/navigation-pending';

/** How long a load runs before the notice says it's still going. */
export const SLOW_AFTER_MS = 4000;

/**
 * A line that appears only once a load has run long (#200): a slow API or a
 * cold start then reads as expected rather than broken. Inside the loading
 * region's live region, so a screen reader hears it too. Mounted with every
 * placeholder, it also holds the header's loading cue while it shows.
 */
export default function SlowNotice({
    children,
    after = SLOW_AFTER_MS,
}: {
    /** What to say once the load runs long; `null` holds the cue only. */
    children: React.ReactNode | null;
    after?: number;
}) {
    const [shown, setShown] = useState(false);
    // Mounted with every loading placeholder, so the wolf keeps going (#200).
    useHoldLoading();
    useEffect(() => {
        const timer = setTimeout(() => setShown(true), after);
        return () => clearTimeout(timer);
    }, [after]);
    if (!shown || children === null) return null;
    // Pinned to the bottom of the screen: seen without scrolling, and it
    // takes no room, so the page doesn't move when it appears or goes.
    return (
        <p className="fixed inset-x-0 bottom-6 z-20 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-full border border-border bg-surface px-4 py-2 text-center text-sm text-muted-foreground shadow-lg">
            {children}
        </p>
    );
}
