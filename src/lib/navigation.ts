/**
 * In-site navigation memory (#196).
 *
 * A "back to the list" link should behave like the browser's Back button when
 * the visitor really did come from that list: the list then comes back with
 * its filters, sort, page and scroll position intact. But Back is only safe
 * when the previous history entry is ours. Arriving from a search engine or a
 * shared link, Back would leave the site.
 *
 * `document.referrer` cannot tell us this, because it does not change on
 * client-side navigations. So the site keeps its own record of the last two
 * paths it showed, in `sessionStorage` (per tab, gone when the tab closes).
 * These functions are the pure part; `NavigationTracker` feeds them.
 */

export type Visits = {
    /** The path shown before this one, when the visitor came from within the site. */
    previous: string | null;
    /** The path being shown. */
    current: string | null;
};

export const NO_VISITS: Visits = { previous: null, current: null };

export const VISITS_KEY = 'bd:visits';

/**
 * The record after showing `here`.
 *
 * - Showing the same path again (a reload, a re-render) changes nothing.
 * - The first page of a document load counts as in-site only when the
 *   referrer is this site; otherwise the previous entry is someone else's.
 */
export function visit(
    visits: Visits,
    here: string,
    opts: { firstLoad: boolean; referrerIsSite: boolean },
): Visits {
    if (visits.current === here) return visits;
    if (opts.firstLoad && !opts.referrerIsSite) {
        return { previous: null, current: here };
    }
    return { previous: visits.current, current: here };
}

/** The path part of an href or path, without its query or fragment. */
export function pathOf(href: string) {
    const cut = href.search(/[?#]/);
    return cut === -1 ? href : href.slice(0, cut);
}

/**
 * Whether a link to `href` can be a history Back instead: the page before
 * this one was `href`'s page (any query), and the tab has an entry to go back
 * to. A tab opened fresh (middle-click, a new window) has no entry behind it,
 * even if its copied session storage says otherwise.
 */
export function canGoBackTo(
    visits: Visits,
    href: string,
    historyLength: number,
) {
    if (historyLength < 2 || visits.previous === null) return false;
    return pathOf(visits.previous) === pathOf(href);
}

export function readVisits(storage: Pick<Storage, 'getItem'>): Visits {
    try {
        const raw = storage.getItem(VISITS_KEY);
        if (!raw) return NO_VISITS;
        const parsed = JSON.parse(raw) as Partial<Visits>;
        return {
            previous:
                typeof parsed.previous === 'string' ? parsed.previous : null,
            current: typeof parsed.current === 'string' ? parsed.current : null,
        };
    } catch {
        return NO_VISITS;
    }
}

export function writeVisits(
    storage: Pick<Storage, 'setItem'>,
    visits: Visits,
): void {
    try {
        storage.setItem(VISITS_KEY, JSON.stringify(visits));
    } catch {
        // Storage can be full or disabled; the links then fall back to plain links.
    }
}
