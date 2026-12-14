import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Keeps the BDD guard contract (issue #197) complete: every method of every
 * route under src/app/api/admin, and every page under src/app/admin, must have
 * a row in the matching feature's Examples tables — and every row must still
 * point at something real. The features themselves only run where the
 * integration secrets exist; this check runs everywhere, so a new admin route
 * can't quietly ship without its 401/403 scenarios.
 */

const root = path.resolve(__dirname, '../../..');
const METHOD =
    /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g;

function filesNamed(dir: string, name: string): string[] {
    return readdirSync(path.join(root, dir), {
        recursive: true,
        encoding: 'utf8',
    })
        .filter((f) => path.basename(f) === name)
        .map((f) => path.join(dir, f).split(path.sep).join('/'));
}

/** `/api/admin/books/[id]` → a regex that a concrete row like `/api/admin/books/1` must match. */
function routePattern(urlPath: string): RegExp {
    const escaped = urlPath
        .split('/')
        .map((seg) =>
            /^\[.+\]$/.test(seg)
                ? '[^/]+'
                : seg.replace(/[.*+?^${}()|\\]/g, '\\$&'),
        )
        .join('/');
    return new RegExp(`^${escaped}$`);
}

/** Example rows of the Scenario Outline whose title contains `title`, as arrays of cells. */
function outlineRows(feature: string, title: string): string[][] {
    const text = readFileSync(path.join(root, feature), 'utf8');
    const section = text
        .split(/^\s*Scenario(?: Outline)?:/m)
        .find((s) => s.split('\n')[0].includes(title));
    if (!section) throw new Error(`${feature}: no scenario titled "${title}"`);
    const rows = section
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('|'))
        .map((l) =>
            l
                .slice(1, -1)
                .split('|')
                .map((c) => c.trim()),
        );
    return rows.slice(1); // drop the header row
}

const adminRoutes = filesNamed('src/app/api/admin', 'route.ts').flatMap(
    (file) => {
        const url = `/${path.posix.dirname(file).replace(/^src\/app\//, '')}`;
        const source = readFileSync(path.join(root, file), 'utf8');
        return [...source.matchAll(METHOD)].map((m) => ({
            method: m[1],
            url,
            pattern: routePattern(url),
        }));
    },
);

const adminPages = filesNamed('src/app/admin', 'page.tsx').map((file) => {
    // Route groups like `(dashboard)` organise files without adding to the URL.
    const dir = path.posix
        .dirname(file)
        .replace(/^src\/app/, '')
        .replace(/\/\([^/]+\)/g, '');
    return { url: dir, pattern: routePattern(dir) };
});

describe('BDD guard contract covers every admin route', () => {
    it('finds the admin routes and pages it is checking', () => {
        expect(adminRoutes.length).toBeGreaterThan(0);
        expect(adminPages.length).toBeGreaterThan(0);
    });

    for (const title of [
        'An anonymous caller is rejected with 401',
        'A signed-in non-admin is rejected with 403',
    ]) {
        describe(`admin-guard.feature: "${title}"`, () => {
            const rows = outlineRows('features/admin-guard.feature', title).map(
                ([method, url]) => ({ method, url }),
            );

            it('has a row for every method of every admin route', () => {
                const missing = adminRoutes
                    .filter(
                        (r) =>
                            !rows.some(
                                (row) =>
                                    row.method === r.method &&
                                    r.pattern.test(row.url),
                            ),
                    )
                    .map((r) => `${r.method} ${r.url}`);
                expect(missing).toEqual([]);
            });

            it('has no row for a route or method that does not exist', () => {
                const stale = rows
                    .filter(
                        (row) =>
                            !adminRoutes.some(
                                (r) =>
                                    r.method === row.method &&
                                    r.pattern.test(row.url),
                            ),
                    )
                    .map((row) => `${row.method} ${row.url}`);
                expect(stale).toEqual([]);
            });
        });
    }

    for (const title of [
        'An anonymous visitor is sent to the login page',
        'A signed-in non-admin is sent to the home page',
    ]) {
        describe(`admin-pages.feature: "${title}"`, () => {
            const rows = outlineRows('features/admin-pages.feature', title).map(
                ([url]) => url,
            );

            it('has a row for every admin page', () => {
                const missing = adminPages
                    .filter((p) => !rows.some((url) => p.pattern.test(url)))
                    .map((p) => p.url);
                expect(missing).toEqual([]);
            });

            it('has no row for a page that does not exist', () => {
                const stale = rows.filter(
                    (url) => !adminPages.some((p) => p.pattern.test(url)),
                );
                expect(stale).toEqual([]);
            });
        });
    }
});
