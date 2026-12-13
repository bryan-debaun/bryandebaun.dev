import { describe, expect, it } from 'vitest';
import {
    NO_VISITS,
    VISITS_KEY,
    canGoBackTo,
    pathOf,
    readVisits,
    visit,
    writeVisits,
} from '@/lib/navigation';

const inSite = { firstLoad: false, referrerIsSite: true };

describe('visit', () => {
    it('remembers the page before this one', () => {
        const a = visit(NO_VISITS, '/media', {
            firstLoad: true,
            referrerIsSite: false,
        });
        expect(a).toEqual({ previous: null, current: '/media' });
        expect(visit(a, '/movies/3', inSite)).toEqual({
            previous: '/media',
            current: '/movies/3',
        });
    });

    it('changes nothing when the same page is shown again (a reload)', () => {
        const v = { previous: '/media', current: '/movies/3' };
        expect(
            visit(v, '/movies/3', { firstLoad: true, referrerIsSite: false }),
        ).toBe(v);
    });

    it('forgets the stored page when the visitor arrived from elsewhere', () => {
        // Left the site from /media, then came back to a movie from a search engine.
        const v = { previous: null, current: '/media' };
        expect(
            visit(v, '/movies/3', { firstLoad: true, referrerIsSite: false }),
        ).toEqual({ previous: null, current: '/movies/3' });
    });

    it('trusts a full page load that came from this site', () => {
        const v = { previous: null, current: '/media' };
        expect(
            visit(v, '/movies/3', { firstLoad: true, referrerIsSite: true }),
        ).toEqual({ previous: '/media', current: '/movies/3' });
    });
});

describe('canGoBackTo', () => {
    const fromMedia = { previous: '/media', current: '/movies/3' };

    it('goes back when the previous page is the link’s page, whatever its query', () => {
        expect(canGoBackTo(fromMedia, '/media', 3)).toBe(true);
        expect(canGoBackTo(fromMedia, '/media?tab=movies', 3)).toBe(true);
    });

    it('links instead when the previous page was somewhere else', () => {
        expect(canGoBackTo(fromMedia, '/books', 3)).toBe(false);
        expect(
            canGoBackTo({ previous: '/', current: '/movies/3' }, '/media', 3),
        ).toBe(false);
    });

    it('links instead when there is no previous in-site page', () => {
        expect(canGoBackTo(NO_VISITS, '/media', 3)).toBe(false);
    });

    it('links instead in a fresh tab, whatever storage says', () => {
        expect(canGoBackTo(fromMedia, '/media', 1)).toBe(false);
    });
});

describe('pathOf', () => {
    it('drops the query and fragment', () => {
        expect(pathOf('/media?tab=games#x')).toBe('/media');
        expect(pathOf('/media#x')).toBe('/media');
        expect(pathOf('/media')).toBe('/media');
    });
});

describe('readVisits and writeVisits', () => {
    function store(initial?: string) {
        const data = new Map<string, string>();
        if (initial !== undefined) data.set(VISITS_KEY, initial);
        return {
            data,
            getItem: (k: string) => data.get(k) ?? null,
            setItem: (k: string, v: string) => void data.set(k, v),
        };
    }

    it('round-trips', () => {
        const s = store();
        writeVisits(s, { previous: '/a', current: '/b' });
        expect(readVisits(s)).toEqual({ previous: '/a', current: '/b' });
    });

    it('reads nothing from empty, corrupt or odd storage', () => {
        expect(readVisits(store())).toEqual(NO_VISITS);
        expect(readVisits(store('{not json'))).toEqual(NO_VISITS);
        expect(readVisits(store('{"previous":5,"current":["x"]}'))).toEqual(
            NO_VISITS,
        );
    });

    it('shrugs off storage that refuses writes', () => {
        expect(() =>
            writeVisits(
                {
                    setItem: () => {
                        throw new Error('QuotaExceededError');
                    },
                },
                NO_VISITS,
            ),
        ).not.toThrow();
    });
});
