/**
 * Browser-side calls to this site's catalog routes (#170). Reads go to the
 * public `/api/mcp/<kind>` proxies, writes to the admin-guarded
 * `/api/admin/<kind>` handlers; neither reaches the MCP server directly.
 *
 * One factory serves every kind, replacing the per-kind repository modules.
 */

export type CatalogEndpoints = {
    /** Path segment under /api/mcp and /api/admin, e.g. `books`. */
    path: string;
    /** Key of the array in the list response, e.g. `books` in `{ books, total }`. */
    listKey: string;
};

export type CatalogClient<T, C, U> = {
    list(): Promise<T[]>;
    create(body: C): Promise<T>;
    update(id: number, body: U): Promise<T>;
    remove(id: number): Promise<void>;
};

/** The route's own `{ error }` message when it sent one, else a generic one. */
async function failure(res: Response, fallback: string): Promise<Error> {
    try {
        const body = (await res.json()) as { error?: unknown };
        if (typeof body?.error === 'string') return new Error(body.error);
    } catch {
        // not JSON: use the fallback
    }
    return new Error(`${fallback} (${res.status})`);
}

async function send<T>(
    url: string,
    init: RequestInit,
    fallback: string,
): Promise<T> {
    const res = await fetch(url, init);
    if (!res.ok) throw await failure(res, fallback);
    return (res.status === 204 ? undefined : await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
});

export function catalogClient<T, C = Partial<T>, U = Partial<T>>({
    path,
    listKey,
}: CatalogEndpoints): CatalogClient<T, C, U> {
    return {
        async list() {
            const data = await send<Record<string, unknown>>(
                `/api/mcp/${path}`,
                {},
                `Failed to load ${path}`,
            );
            const items = data?.[listKey];
            if (!Array.isArray(items)) {
                throw new Error(`Failed to load ${path}: unexpected response`);
            }
            return items as T[];
        },
        create: (body) =>
            send<T>(
                `/api/admin/${path}`,
                json('POST', body),
                `Failed to create`,
            ),
        update: (id, body) =>
            send<T>(
                `/api/admin/${path}/${id}`,
                json('PATCH', body),
                `Failed to update`,
            ),
        remove: (id) =>
            send<void>(
                `/api/admin/${path}/${id}`,
                { method: 'DELETE' },
                `Failed to delete`,
            ),
    };
}

const normalise = (s: string) => s.trim().toLowerCase();

/**
 * Ids for the names typed into a form (a book's authors, an album's
 * artists): an existing entry when the name matches one, ignoring case and
 * surrounding space, otherwise a new entry by that name.
 */
export async function idsByName(
    people: CatalogClient<
        { id: number; name: string },
        { name: string },
        unknown
    >,
    names: string[],
): Promise<number[]> {
    if (names.length === 0) return [];
    const existing = await people.list();
    const ids: number[] = [];
    for (const name of names) {
        const match = existing.find(
            (p) => normalise(p.name) === normalise(name),
        );
        ids.push(match ? match.id : (await people.create({ name })).id);
    }
    return ids;
}
