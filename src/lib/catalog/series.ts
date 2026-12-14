import type {
    AddReviewRequest,
    CreateSeriesRequest,
    Series,
    UpdateSeriesRequest,
} from '@bryandebaun/mcp-client';
import { catalogClient } from './client';

/**
 * The admin's series writes (#195): the series itself, its rating, and which
 * entries are in it. Browser-side; every call goes through this site's
 * admin routes.
 */

export const seriesClient = catalogClient<
    Series,
    CreateSeriesRequest,
    UpdateSeriesRequest
>({ path: 'series', listKey: 'series' });

async function send(url: string, method: string, body: unknown) {
    const res = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
            const data = (await res.json()) as { error?: unknown };
            if (typeof data?.error === 'string') message = data.error;
        } catch {
            // not JSON: keep the status
        }
        throw new Error(message);
    }
}

/** Rate or review a series; each call adds a review, the newest shows. */
export const reviewSeries = (id: number, review: AddReviewRequest) =>
    send(`/api/admin/series/${id}/reviews`, 'POST', review);

/** Where an entry sits: a series and a position, either of which may be unset. */
export type Placement = {
    seriesId?: number | null;
    seriesPosition?: number | null;
};

/** Put an entry in a series, move it, or take it out. */
export const placeEntry = (path: string, id: number, placement: Placement) =>
    send(`/api/admin/${path}/${id}`, 'PATCH', placement);

/** What the editor needs of an entry. */
export type Member = {
    id: number;
    seriesId?: number | null;
    seriesPosition?: number | null;
};

/** An entry the editor keeps in the series, at a position or none. */
export type Slot = { id: number; position: number | null };

export type PlacementChange = { id: number; placement: Placement };

/**
 * The entry writes that turn `entries` (the kind's entries as saved) into a
 * series holding exactly `slots`, in two rounds.
 *
 * A position is unique within a series, so moves are done in two rounds: the
 * first takes entries out and clears the positions that change; the second
 * sets the new ones. Swapping two entries then never has them both claim one
 * position at once. Entries whose place doesn't change are left alone.
 */
export function placementPlan(
    seriesId: number,
    entries: Member[],
    slots: Slot[],
): { first: PlacementChange[]; second: PlacementChange[] } {
    const first: PlacementChange[] = [];
    const second: PlacementChange[] = [];
    const kept = new Map(slots.map((s) => [s.id, s.position]));

    for (const e of entries) {
        const was = e.seriesPosition ?? null;
        if (e.seriesId === seriesId) {
            if (!kept.has(e.id)) {
                first.push({
                    id: e.id,
                    placement: { seriesId: null, seriesPosition: null },
                });
                continue;
            }
            const now = kept.get(e.id) ?? null;
            if (now === was) continue;
            if (was !== null) {
                first.push({ id: e.id, placement: { seriesPosition: null } });
            }
            if (now !== null) {
                second.push({ id: e.id, placement: { seriesPosition: now } });
            }
        } else if (kept.has(e.id)) {
            // Joining from no series or another one: series and position together.
            second.push({
                id: e.id,
                placement: { seriesId, seriesPosition: kept.get(e.id) ?? null },
            });
        }
    }
    return { first, second };
}

/** The first position two slots share, or null when they're all distinct. */
export function sharedPosition(slots: Slot[]): number | null {
    const seen = new Set<number>();
    for (const s of slots) {
        if (s.position === null) continue;
        if (seen.has(s.position)) return s.position;
        seen.add(s.position);
    }
    return null;
}

/** Apply a plan: each round's writes together, the second after the first. */
export async function applyPlan(
    path: string,
    plan: ReturnType<typeof placementPlan>,
): Promise<void> {
    await Promise.all(
        plan.first.map((c) => placeEntry(path, c.id, c.placement)),
    );
    await Promise.all(
        plan.second.map((c) => placeEntry(path, c.id, c.placement)),
    );
}
