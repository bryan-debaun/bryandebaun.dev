// The components an article body's directives render as (#203). See
// `src/lib/article-directives.ts` for the syntax.

import type { ReactNode } from 'react';
import Link from 'next/link';
import Stars from '@/components/Stars';
import {
    type CalloutKind,
    type LibraryEntry,
    type LibraryKind,
    type LibraryRef,
    libraryHref,
} from '@/lib/article-directives';

const CALLOUT_STYLE: Record<CalloutKind, { title: string; className: string }> =
    {
        note: {
            title: 'Note',
            className: 'border-accent bg-accent-subtle',
        },
        warning: {
            title: 'Warning',
            className: 'border-foreground bg-surface-muted',
        },
    };

/** `:::note` / `:::warning`: a titled aside within the text. */
export function Callout({
    kind,
    title,
    children,
}: {
    kind: CalloutKind;
    title?: string;
    children: ReactNode;
}) {
    const style = CALLOUT_STYLE[kind];
    return (
        <aside
            role="note"
            data-callout={kind}
            className={`not-prose my-6 rounded-md border-l-4 px-4 py-3 text-foreground ${style.className}`}
        >
            <p className="m-0 text-sm font-semibold uppercase tracking-wide">
                {title ?? style.title}
            </p>
            <div className="prose max-w-none [&>:first-child]:mt-2 [&>:last-child]:mb-0">
                {children}
            </div>
        </aside>
    );
}

const NOUN: Record<LibraryKind, string> = {
    book: 'Book',
    movie: 'Movie',
    game: 'Game',
};

const CARD_CLASS =
    'card-glow not-prose my-6 flex flex-col gap-1 p-4 no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-ring focus-visible:ring-offset-background';

/**
 * `::book{id=82}` (and `movie`, `game`): a card linking into the library.
 *
 * - `entry` given: the entry's title, details and rating.
 * - `entry` null: the library has no such entry (or couldn't say), so the
 *   card renders nothing rather than a broken link.
 * - `entry` undefined: the editor's preview, which has no server reads; a
 *   placeholder says what the published page will show.
 */
export function LibraryCard({
    reference,
    entry,
}: {
    reference: LibraryRef;
    entry: LibraryEntry | null | undefined;
}) {
    const noun = NOUN[reference.kind];
    if (entry === null) return null;
    if (entry === undefined) {
        return (
            <Link
                href={libraryHref(reference)}
                data-library-card={reference.kind}
                className={CARD_CLASS}
            >
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {noun}
                </span>
                <span className="font-semibold text-foreground">
                    {noun} #{reference.id}
                </span>
                <span className="text-sm text-muted-foreground">
                    Its title and rating show on the published page.
                </span>
            </Link>
        );
    }
    return (
        <Link
            href={entry.href}
            data-library-card={entry.kind}
            className={CARD_CLASS}
        >
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {noun}
            </span>
            <span className="font-semibold text-foreground">{entry.title}</span>
            {entry.detail ? (
                <span className="text-sm text-muted-foreground">
                    {entry.detail}
                </span>
            ) : null}
            {typeof entry.rating === 'number' ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Stars value={entry.rating} />
                    <span>{entry.rating} / 10</span>
                </div>
            ) : null}
        </Link>
    );
}
