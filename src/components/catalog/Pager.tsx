'use client';

import type React from 'react';
import { pageLinks } from '@/lib/catalog/library';

const linkBase =
    'inline-flex min-w-9 items-center justify-center rounded-md px-2.5 py-1.5 text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Page links under a list (#195): `‹ 1 … 4 5 6 … 12 ›`, first and last always
 * shown. Each is a real link, so middle-click and no-JS work; a plain click
 * goes through `onGo` instead, without a trip to the server.
 */
export default function Pager({
    page,
    pages,
    label,
    href,
    onGo,
}: {
    page: number;
    pages: number;
    /** What is paged, for the landmark: "Pages of books". */
    label: string;
    href: (page: number) => string;
    onGo: (page: number) => void;
}) {
    if (pages <= 1) return null;

    function click(e: React.MouseEvent<HTMLAnchorElement>, target: number) {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
            return;
        e.preventDefault();
        onGo(target);
    }

    const step = (target: number, text: string, name: string) =>
        target < 1 || target > pages ? (
            <span
                className={`${linkBase} text-muted-foreground/50`}
                aria-hidden="true"
            >
                {text}
            </span>
        ) : (
            <a
                href={href(target)}
                className={`${linkBase} text-muted-foreground hover:bg-accent-subtle hover:text-foreground`}
                aria-label={name}
                onClick={(e) => click(e, target)}
            >
                {text}
            </a>
        );

    return (
        <nav aria-label={label} className="mt-4">
            <ul className="flex flex-wrap items-center justify-center gap-1">
                <li>{step(page - 1, '‹', 'Previous page')}</li>
                {pageLinks(page, pages).map((p, i) =>
                    p === '…' ? (
                        <li
                            // Two gaps at most; their position is their identity.
                            key={`gap-${i}`}
                            className={`${linkBase} text-muted-foreground`}
                            aria-hidden="true"
                        >
                            …
                        </li>
                    ) : (
                        <li key={p}>
                            <a
                                href={href(p)}
                                aria-current={p === page ? 'page' : undefined}
                                aria-label={`Page ${p}`}
                                className={`${linkBase} ${
                                    p === page
                                        ? 'bg-accent-subtle font-semibold text-foreground'
                                        : 'text-muted-foreground hover:bg-accent-subtle hover:text-foreground'
                                }`}
                                onClick={(e) => click(e, p)}
                            >
                                {p}
                            </a>
                        </li>
                    ),
                )}
                <li>{step(page + 1, '›', 'Next page')}</li>
            </ul>
        </nav>
    );
}
