'use client';

import type React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { canGoBackTo, readVisits } from '@/lib/navigation';

/**
 * A link to a parent page that acts as the browser's Back button when the
 * visitor came from that page (#196). Going back brings the list back as they
 * left it, with its tab, sort, page and scroll position. Otherwise, for
 * a visitor who arrived from a search engine or a shared link, it is an
 * ordinary link.
 *
 * It stays a real `<a href>`, so middle-click, "open in new tab" and no-JS
 * all still work; only a plain left click is turned into a Back.
 */
export default function ReturnLink({
    href,
    className,
    children,
}: {
    href: string;
    className?: string;
    children: React.ReactNode;
}) {
    const router = useRouter();

    function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
        if (
            e.defaultPrevented ||
            e.button !== 0 ||
            e.metaKey ||
            e.ctrlKey ||
            e.shiftKey ||
            e.altKey
        ) {
            return;
        }
        let back = false;
        try {
            back = canGoBackTo(
                readVisits(window.sessionStorage),
                href,
                window.history.length,
            );
        } catch {
            back = false; // storage disabled: be a plain link
        }
        if (back) {
            e.preventDefault();
            router.back();
        }
    }

    return (
        <Link href={href} onClick={onClick} className={className}>
            {children}
        </Link>
    );
}
