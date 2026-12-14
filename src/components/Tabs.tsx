'use client';

import React from 'react';

type Tab = { id: string; label: string; panel: React.ReactNode };

/**
 * Tabs styled like the header nav (#69): uppercase labels, an accent
 * underline on the selected one. The tab row scrolls sideways on its own when
 * it doesn't fit, rather than widening the page. Arrow keys, Home and End
 * move between tabs and select them (automatic activation: every panel is
 * already rendered, so switching is instant).
 *
 * With `param`, the selected tab lives in the URL (`?tab=movies`) so a reload,
 * a shared link or coming Back to the page shows the same tab (#196). The
 * first tab is the default and leaves the URL clean. Switching replaces the
 * history entry rather than adding one: a tab is a view of the page, not a
 * place, so Back still leaves the page.
 */
export default function Tabs({
    tabs,
    defaultIndex = 0,
    selectedId,
    param,
    resetParams = [],
}: {
    tabs: Tab[];
    defaultIndex?: number;
    /** The tab to start on, e.g. from the page's search params. */
    selectedId?: string;
    /** The search param that records the selected tab. */
    param?: string;
    /**
     * Params that belong to the selected tab's content (a list's sort and
     * page): cleared on a switch, so the new tab starts from its defaults.
     */
    resetParams?: readonly string[];
}) {
    const start = tabs.findIndex((t) => t.id === selectedId);
    const [selected, setSelected] = React.useState(
        start === -1 ? defaultIndex : start,
    );
    const btnRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

    function choose(idx: number) {
        const changed = idx !== selected;
        setSelected(idx);
        if (!param) return;
        const url = new URL(window.location.href);
        if (changed) for (const p of resetParams) url.searchParams.delete(p);
        if (idx === 0) url.searchParams.delete(param);
        else url.searchParams.set(param, tabs[idx].id);
        // Next's router picks up native history calls (useSearchParams stays in sync).
        window.history.replaceState(null, '', url);
    }

    function select(idx: number) {
        choose(idx);
        btnRefs.current[idx]?.focus();
    }

    function onKeyDown(e: React.KeyboardEvent, index: number) {
        const last = tabs.length - 1;
        const target =
            e.key === 'ArrowRight'
                ? index === last
                    ? 0
                    : index + 1
                : e.key === 'ArrowLeft'
                  ? index === 0
                      ? last
                      : index - 1
                  : e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? last
                      : null;
        if (target === null) return;
        e.preventDefault();
        select(target);
    }

    return (
        <div>
            <div
                role="tablist"
                aria-orientation="horizontal"
                className="-mx-6 flex overflow-x-auto border-b border-border px-6 scrollbar-none sm:mx-0 sm:px-0"
            >
                {tabs.map((t, i) => {
                    const active = selected === i;
                    return (
                        <button
                            key={t.id}
                            id={`tab-${t.id}`}
                            ref={(el) => {
                                btnRefs.current[i] = el;
                            }}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-controls={`panel-${t.id}`}
                            tabIndex={active ? 0 : -1}
                            className={`relative shrink-0 cursor-pointer px-3 py-3 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] transition-colors first:pl-0 after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent after:shadow-[0_0_10px_var(--accent)] after:transition-opacity first:after:left-0 focus:outline-none focus-visible:text-foreground focus-visible:underline ${
                                active
                                    ? 'text-foreground after:opacity-100'
                                    : 'text-muted-foreground after:opacity-0 hover:text-foreground'
                            }`}
                            onClick={() => choose(i)}
                            onKeyDown={(e) => onKeyDown(e, i)}
                        >
                            {t.label}
                        </button>
                    );
                })}
            </div>

            <div className="mt-6">
                {tabs.map((t, i) => (
                    <div
                        key={t.id}
                        id={`panel-${t.id}`}
                        role="tabpanel"
                        aria-labelledby={`tab-${t.id}`}
                        hidden={selected !== i}
                    >
                        {t.panel}
                    </div>
                ))}
            </div>
        </div>
    );
}
