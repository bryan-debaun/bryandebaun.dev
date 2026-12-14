'use client';

import { useSearchParams } from 'next/navigation';
import {
    DEFAULT_SORT,
    formatSort,
    parseSort,
    type Sort,
    type SortKey,
} from './library';

/**
 * A library list's view, kept in the URL (#195): `sort`, `page`, and `open`
 * (the series shown expanded). A reload, a shared link or coming Back shows
 * the same view.
 *
 * Changes go through the History API, which Next's router follows: the list
 * re-renders from the data it already has, with no trip to the server. A page
 * is a place, so it adds a history entry; a sort or an expanded series is a
 * view of the same place, so it replaces the entry.
 *
 * Every list on a page reads the same params; `Tabs` clears them when the tab
 * changes (`resetParams`), so they only ever describe the visible list.
 */
export function useListParams(sorts: readonly SortKey[]) {
    const params = useSearchParams();
    const read = (key: string) => params?.get(key) ?? null;

    const sort = parseSort(read('sort'), sorts);
    const open = new Set(
        (read('open') ?? '')
            .split(',')
            .map(Number)
            .filter((n) => Number.isInteger(n) && n > 0),
    );

    function withChanges(change: Record<string, string | null>) {
        const next = new URLSearchParams(params?.toString() ?? '');
        for (const [key, value] of Object.entries(change)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
        }
        const qs = next.toString();
        return qs ? `?${qs}` : '';
    }

    function go(change: Record<string, string | null>, push: boolean) {
        const url = `${window.location.pathname}${withChanges(change)}${window.location.hash}`;
        if (push) window.history.pushState(null, '', url);
        else window.history.replaceState(null, '', url);
    }

    const pageValue = (page: number) => (page <= 1 ? null : String(page));

    return {
        sort,
        /** The raw `page` param; the table clamps it to the pages it has. */
        page: read('page'),
        isOpen: (seriesId: number) => open.has(seriesId),
        /** A new order starts again from the first page. */
        setSort(next: Sort) {
            const same =
                next.key === DEFAULT_SORT.key &&
                next.order === DEFAULT_SORT.order;
            go({ sort: same ? null : formatSort(next), page: null }, false);
        },
        setPage: (page: number) => go({ page: pageValue(page) }, true),
        /** The href of a page, for a real link (middle-click, no JS). */
        pageHref: (page: number) =>
            withChanges({ page: pageValue(page) }) || '?',
        toggleOpen(seriesId: number) {
            const ids = new Set(open);
            if (ids.has(seriesId)) ids.delete(seriesId);
            else ids.add(seriesId);
            go(
                {
                    open: ids.size
                        ? [...ids].sort((a, b) => a - b).join(',')
                        : null,
                },
                false,
            );
        },
    };
}
