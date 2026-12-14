'use client';

import { useEffect, useState } from 'react';
import WolfMark from '@/components/brand/WolfMark';
import { useHoldLoading } from '@/lib/navigation-pending';

/** How long a load runs before the cue says it's still going. */
export const SLOW_AFTER_MS = 4000;

/**
 * The loading cue (#200): a card floating over a page's placeholder, with
 * the wolf blinking and a line saying what is loading. It fades in after a
 * moment (globals.css, `.loading-cue`), so a quick load never flashes it, and
 * after `SLOW_AFTER_MS` it says the server may be waking up, so a cold start
 * reads as expected rather than broken. It floats, so the page doesn't move
 * when it comes or goes.
 *
 * The text is in the DOM from the start (only its appearance is delayed), so
 * the surrounding status region announces it at once. Mounted with every
 * placeholder, it also holds the header's loading cue.
 */
export default function LoadingCue({
    label,
    slow,
    after = SLOW_AFTER_MS,
}: {
    label: string;
    /** The line once the load runs long; `null` keeps the label. */
    slow: string | null;
    after?: number;
}) {
    const [isSlow, setIsSlow] = useState(false);
    useHoldLoading();
    useEffect(() => {
        if (slow === null) return;
        const timer = setTimeout(() => setIsSlow(true), after);
        return () => clearTimeout(timer);
    }, [after, slow]);
    return (
        <div className="loading-cue pointer-events-none absolute inset-x-0 top-10 z-10 flex justify-center px-4">
            <p className="flex max-w-md items-center gap-4 rounded-2xl border border-border bg-surface/75 px-6 py-4 text-base font-medium text-foreground shadow-xl backdrop-blur-sm">
                <WolfMark busy className="h-12 w-auto shrink-0" />
                <span>{isSlow && slow ? slow : `${label}…`}</span>
            </p>
        </div>
    );
}
