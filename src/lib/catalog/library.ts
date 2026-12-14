import type { Series } from '@bryandebaun/mcp-client';

/**
 * The public library's rows (#195): series gathered into one row, then
 * sorted and paged. Pure functions, so the table, its tests and any page can
 * share them.
 *
 * The API has no sort, and a series can only be gathered from the whole
 * list, so this works on a kind's full list. The library is a personal one:
 * hundreds of entries at most.
 */

/** What the library needs of an entry; every catalog kind has these. */
export type LibraryEntry = {
    id: number;
    rating?: number | null;
    status?: string;
    createdAt?: string;
    seriesId?: number | null;
    seriesPosition?: number | null;
};

export type EntryRow<T> = { type: 'entry'; key: string; item: T };
export type SeriesRow<T> = {
    type: 'series';
    key: string;
    series: Series;
    /** In series order: by position, then release. */
    entries: T[];
};
export type LibraryRow<T> = EntryRow<T> | SeriesRow<T>;

/** How a kind names and dates its entries. */
export type EntryFacts<T> = {
    label: (item: T) => string;
    /** Published or released, when the kind has a date. */
    date?: (item: T) => string | null | undefined;
};

export const SORT_KEYS = ['added', 'title', 'date', 'rating'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type Order = 'asc' | 'desc';
export type Sort = { key: SortKey; order: Order };

/** Newest additions first: the order the library has always had. */
export const DEFAULT_SORT: Sort = { key: 'added', order: 'desc' };

export const PAGE_SIZE = 25;

/** The URL params a list's view lives in; a tab switch clears them. */
export const LIST_PARAMS = ['sort', 'page', 'open'] as const;

/* ---------- grouping ---------- */

const time = (iso: string | null | undefined) => {
    const t = iso ? Date.parse(iso) : Number.NaN;
    return Number.isNaN(t) ? null : t;
};

/** Series order: by position (unplaced last), then by date, then by id. */
export function seriesOrder<T extends LibraryEntry>(
    entries: T[],
    facts: EntryFacts<T>,
): T[] {
    return [...entries].sort((a, b) => {
        const pa = a.seriesPosition ?? Number.POSITIVE_INFINITY;
        const pb = b.seriesPosition ?? Number.POSITIVE_INFINITY;
        if (pa !== pb) return pa - pb;
        const da = time(facts.date?.(a)) ?? Number.POSITIVE_INFINITY;
        const db = time(facts.date?.(b)) ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
        return a.id - b.id;
    });
}

/**
 * One row per series that has entries here, one row per entry outside a
 * series. An entry naming a series this list doesn't know (it failed to load,
 * say) stays a row of its own rather than vanishing.
 */
export function groupRows<T extends LibraryEntry>(
    items: T[],
    series: Series[],
    facts: EntryFacts<T>,
): LibraryRow<T>[] {
    const byId = new Map(series.map((s) => [s.id, s]));
    const members = new Map<number, T[]>();
    const rows: LibraryRow<T>[] = [];
    for (const item of items) {
        const s = item.seriesId == null ? undefined : byId.get(item.seriesId);
        if (!s) {
            rows.push({ type: 'entry', key: `entry-${item.id}`, item });
            continue;
        }
        const list = members.get(s.id);
        if (list) list.push(item);
        else {
            members.set(s.id, [item]);
            // Placeholder, filled below: keeps the series where its first entry was.
            rows.push({
                type: 'series',
                key: `series-${s.id}`,
                series: s,
                entries: [],
            });
        }
    }
    for (const row of rows) {
        if (row.type === 'series') {
            row.entries = seriesOrder(members.get(row.series.id) ?? [], facts);
        }
    }
    return rows;
}

/** Every entry as a row of its own (the admin view). */
export function entryRows<T extends LibraryEntry>(items: T[]): LibraryRow<T>[] {
    return items.map((item) => ({
        type: 'entry',
        key: `entry-${item.id}`,
        item,
    }));
}

/* ---------- sorting ---------- */

/** "The Matrix" files under M, as on a shelf. */
export function sortTitle(title: string) {
    return title.replace(/^(the|a|an)\s+/i, '').trim();
}

const collator = new Intl.Collator('en', {
    sensitivity: 'base',
    numeric: true,
});

function rowTitle<T>(row: LibraryRow<T>, facts: EntryFacts<T>) {
    return row.type === 'series' ? row.series.title : facts.label(row.item);
}

/** A series dates from its first entry, and was added with its latest. */
function rowValue<T extends LibraryEntry>(
    row: LibraryRow<T>,
    key: Exclude<SortKey, 'title'>,
    facts: EntryFacts<T>,
): number | null {
    const entries = row.type === 'series' ? row.entries : [row.item];
    if (key === 'rating') {
        return row.type === 'series'
            ? row.series.rating
            : (row.item.rating ?? null);
    }
    const times = entries
        .map((e) => time(key === 'date' ? facts.date?.(e) : e.createdAt))
        .filter((t): t is number => t !== null);
    if (!times.length) return null;
    return key === 'date' ? Math.min(...times) : Math.max(...times);
}

/**
 * Rows in the chosen order. Rows with nothing to sort by (unrated, undated)
 * come last either way, and ties fall back to the title, so the order is
 * always the same for the same list.
 */
export function sortRows<T extends LibraryEntry>(
    rows: LibraryRow<T>[],
    sort: Sort,
    facts: EntryFacts<T>,
): LibraryRow<T>[] {
    const dir = sort.order === 'asc' ? 1 : -1;
    const byTitle = (a: LibraryRow<T>, b: LibraryRow<T>) =>
        collator.compare(
            sortTitle(rowTitle(a, facts)),
            sortTitle(rowTitle(b, facts)),
        ) || a.key.localeCompare(b.key);

    if (sort.key === 'title') {
        return [...rows].sort((a, b) => dir * byTitle(a, b));
    }
    const key = sort.key;
    const value = new Map(rows.map((r) => [r.key, rowValue(r, key, facts)]));
    return [...rows].sort((a, b) => {
        const va = value.get(a.key) ?? null;
        const vb = value.get(b.key) ?? null;
        if (va === null || vb === null) {
            if (va !== vb) return va === null ? 1 : -1;
            return byTitle(a, b);
        }
        return dir * (va - vb) || byTitle(a, b);
    });
}

/** `title-asc` and the like, as kept in the URL. */
export function parseSort(
    value: string | null | undefined,
    allowed: readonly SortKey[] = SORT_KEYS,
): Sort {
    const [key, order] = (value ?? '').split('-');
    if (
        (allowed as readonly string[]).includes(key) &&
        (order === 'asc' || order === 'desc')
    ) {
        return { key: key as SortKey, order };
    }
    return DEFAULT_SORT;
}

export const formatSort = (sort: Sort) => `${sort.key}-${sort.order}`;

/* ---------- paging ---------- */

export function pageCount(rows: number, size = PAGE_SIZE) {
    return Math.max(1, Math.ceil(rows / size));
}

/** A page number from the URL, kept within 1..pages. */
export function parsePage(value: string | null | undefined, pages: number) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) return 1;
    return Math.min(n, pages);
}

export function pageOf<R>(rows: R[], page: number, size = PAGE_SIZE): R[] {
    return rows.slice((page - 1) * size, page * size);
}

/**
 * The page links to show: first and last always, the current page and its
 * neighbours, and a gap (`'…'`) for any run they skip. A gap of one page shows
 * that page instead, since a "…" would take as much room.
 *
 * `pageLinks(5, 12)` → `[1, '…', 4, 5, 6, '…', 12]`.
 */
export function pageLinks(current: number, pages: number): (number | '…')[] {
    const keep = new Set([1, pages, current - 1, current, current + 1]);
    const shown = [...keep]
        .filter((p) => p >= 1 && p <= pages)
        .sort((a, b) => a - b);
    const out: (number | '…')[] = [];
    for (const p of shown) {
        const last = out[out.length - 1];
        if (typeof last === 'number' && p - last === 2) out.push(p - 1);
        else if (typeof last === 'number' && p - last > 2) out.push('…');
        out.push(p);
    }
    return out;
}

/* ---------- a series at a glance ---------- */

/**
 * A series' status from its entries': completed when every entry is,
 * not started when none has begun, in progress otherwise.
 */
export function seriesStatus(entries: { status?: string }[]) {
    if (entries.length && entries.every((e) => e.status === 'COMPLETED')) {
        return 'COMPLETED';
    }
    if (entries.every((e) => !e.status || e.status === 'NOT_STARTED')) {
        return 'NOT_STARTED';
    }
    return 'IN_PROGRESS';
}

/** "3 of 8 finished", or just "8 books" before any is. */
export function seriesProgress(
    entries: { status?: string }[],
    nouns: { one: string; many: string },
) {
    const done = entries.filter((e) => e.status === 'COMPLETED').length;
    const total = entries.length;
    const count = `${total} ${total === 1 ? nouns.one : nouns.many}`;
    if (done === 0) return count;
    if (done === total) return `${count}, all finished`;
    return `${count}, ${done} finished`;
}
