'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';

export type NavItem = { href: string; label: string };

type Indicator = {
    left: number;
    width: number;
    visible: boolean;
    snap: boolean;
};

/**
 * The desktop section links with one shared underline (#69). It rests under
 * the current page, glides to the link under the pointer or keyboard focus,
 * and slides to the new page after navigation. When it appears from nothing
 * (first load, or a page outside these sections) it snaps into place and
 * fades in rather than flying across.
 */
export default function SectionNav({
    items,
    current,
}: {
    items: NavItem[];
    current: string | null;
}) {
    const row = useRef<HTMLDivElement>(null);
    const [target, setTarget] = useState<string | null>(null);
    const [indicator, setIndicator] = useState<Indicator>({
        left: 0,
        width: 0,
        visible: false,
        snap: true,
    });
    const key = target ?? current;

    useLayoutEffect(() => {
        const el = row.current;
        if (!el) return;
        const measure = () => {
            const link = key
                ? el.querySelector<HTMLElement>(`[data-href="${key}"]`)
                : null;
            setIndicator((prev) => {
                if (!link) return { ...prev, visible: false };
                // Underline the text, not the padded hit area, and stop at
                // the last letter rather than the tracking after it.
                const style = getComputedStyle(link);
                const pad = Number.parseFloat(style.paddingLeft) || 0;
                const track = Number.parseFloat(style.letterSpacing) || 0;
                return {
                    left: link.offsetLeft + pad,
                    width: Math.max(0, link.offsetWidth - pad * 2 - track),
                    visible: true,
                    snap: !prev.visible,
                };
            });
        };
        measure();
        // Widths change when the web font swaps in; follow them.
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [key]);

    const hrefOf = (e: React.SyntheticEvent) =>
        (e.target as HTMLElement).closest<HTMLElement>('[data-href]')?.dataset
            .href ?? null;

    return (
        <div
            ref={row}
            className="relative flex items-center gap-1"
            onMouseOver={(e) => setTarget(hrefOf(e))}
            onMouseLeave={() => setTarget(null)}
            onFocus={(e) => setTarget(hrefOf(e))}
            onBlur={() => setTarget(null)}
        >
            {items.map(({ href, label }) => (
                <Link
                    key={href}
                    href={href}
                    data-href={href}
                    className="site-nav-link"
                    aria-current={href === current ? 'page' : undefined}
                >
                    {label}
                </Link>
            ))}
            <span
                aria-hidden="true"
                className="site-nav-indicator"
                data-snap={indicator.snap}
                style={{
                    left: indicator.left,
                    width: indicator.width,
                    opacity: indicator.visible ? 1 : 0,
                }}
            />
        </div>
    );
}
