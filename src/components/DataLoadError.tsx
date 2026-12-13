'use client';

import { useEffect } from 'react';
import { logger } from '@/lib/logger';

/** Props Next.js passes to an `error.tsx` boundary (Next 16). */
export type RouteErrorProps = {
    error: Error & { digest?: string };
    retry: () => void;
};

/**
 * Fallback UI for the `error.tsx` boundaries of routes that read MCP data
 * (issue #164). It states plainly that the data could not be loaded, so an
 * outage is never mistaken for an empty list.
 *
 * In production Next.js replaces a server error's message with a generic one;
 * `error.digest` is the reference that matches the server log entry, so it is
 * shown for support. The message itself is not rendered.
 */
export default function DataLoadError({
    title,
    subject,
    error,
    retry,
}: RouteErrorProps & {
    /** Page heading, e.g. "Books". */
    title: string;
    /** What failed to load, e.g. "the book list". */
    subject: string;
}) {
    useEffect(() => {
        logger.error(`${title}: failed to load ${subject}`, error);
    }, [error, subject, title]);

    return (
        <main className="p-6" data-testid="data-load-error">
            <h1 className="text-2xl font-semibold">{title}</h1>
            <div role="alert" className="mt-4">
                <p>
                    Sorry, {subject} couldn&apos;t be loaded right now. The data
                    service may be temporarily unavailable.
                </p>
                {error.digest ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                        Reference: {error.digest}
                    </p>
                ) : null}
            </div>
            <button
                type="button"
                onClick={() => retry()}
                className="mt-4 rounded px-4 py-2 btn btn--primary"
            >
                Try again
            </button>
        </main>
    );
}
