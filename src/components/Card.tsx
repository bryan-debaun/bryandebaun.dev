import type { ReactNode } from 'react';
import Link from 'next/link';

export interface CardProps {
    href: string;
    title: string;
    description?: string | null;
    chips?: string[];
    external?: boolean;
    icon?: ReactNode;
    meta?: ReactNode;
    ariaLabel?: string;
}

const CARD_CLASS =
    'card-glow group flex h-full min-w-0 flex-col gap-3 p-5 no-underline transition duration-150 ease-out transform-gpu motion-safe:hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-ring focus-visible:ring-offset-background';

/**
 * Generic, presentational card whose entire surface is the link. Used for
 * project repositories (external) and article/writing entries (internal).
 *
 * Layout: a title row (optional icon + title), then an optional clamped
 * description, then optional meta line, then up to five rounded-full chips.
 */
export default function Card({
    href,
    title,
    description,
    chips,
    external = false,
    icon,
    meta,
    ariaLabel,
}: CardProps) {
    const inner = (
        <>
            <div className="flex items-center gap-2">
                {icon}
                <h3 className="m-0 min-w-0 break-words text-base font-semibold leading-snug text-foreground">
                    {title}
                </h3>
            </div>

            {description ? (
                <p className="m-0 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {description}
                </p>
            ) : null}

            {meta ? (
                <div className="text-sm text-muted-foreground">{meta}</div>
            ) : null}

            {chips && chips.length > 0 ? (
                <ul className="mt-auto flex list-none flex-wrap gap-2 p-0">
                    {chips.slice(0, 5).map((chip) => (
                        <li
                            key={chip}
                            className="max-w-[10rem] truncate rounded-full bg-accent-subtle px-2.5 py-0.5 font-mono text-[0.7rem] font-medium text-accent"
                        >
                            {chip}
                        </li>
                    ))}
                </ul>
            ) : null}
        </>
    );

    if (external) {
        return (
            <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={ariaLabel}
                className={CARD_CLASS}
            >
                {inner}
            </a>
        );
    }

    return (
        <Link href={href} aria-label={ariaLabel} className={CARD_CLASS}>
            {inner}
        </Link>
    );
}
