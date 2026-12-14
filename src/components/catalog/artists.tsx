'use client';

import type {
    AddReviewRequest,
    Artist,
    CreateArtistRequest,
    UpdateArtistRequest,
} from '@bryandebaun/mcp-client';
import CatalogTable, { type CatalogKind } from './CatalogTable';
import { toRequestBody, type FieldSpec } from './CatalogForm';
import { ratingColumn, textColumn, titleColumn } from './columns';
import { catalogClient, type CatalogClient } from '@/lib/catalog/client';

/**
 * Musicians and bands (#205). Unlike a work, an artist is only rated
 * through its reviews: the server's create and update take no rating. So
 * the form's rating is split off here and, when it changed, saved as a new
 * review, which is what the artist then shows.
 */

const href = (a: Artist) => `/artists/${a.id}`;

const fields: FieldSpec[] = [
    { type: 'text', name: 'name', label: 'Name', required: true },
    { type: 'textarea', name: 'bio', label: 'Bio' },
    { type: 'url', name: 'website', label: 'Website' },
    { type: 'url', name: 'imageUrl', label: 'Picture URL' },
    { type: 'text', name: 'spotifyId', label: 'Spotify link or ID' },
    { type: 'rating' },
];

/** What the form sends: the artist, and the rating to review it with. */
type Rated = { rating?: number | null };
export type ArtistCreate = CreateArtistRequest & Rated;
export type ArtistUpdate = UpdateArtistRequest & Rated;

const base = catalogClient<Artist, CreateArtistRequest, UpdateArtistRequest>({
    path: 'artists',
    listKey: 'artists',
});

async function review(id: number, body: AddReviewRequest): Promise<void> {
    const res = await fetch(`/api/admin/artists/${id}/reviews`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        let message = `Saved, but the rating failed (${res.status})`;
        try {
            const data = (await res.json()) as { error?: unknown };
            if (typeof data?.error === 'string')
                message = `Saved, but the rating failed: ${data.error}`;
        } catch {
            // not JSON: keep the generic message
        }
        throw new Error(message);
    }
}

/**
 * Saves the artist, then a review when the rating is new or different. A
 * cleared rating is left alone: a review must keep a rating or some words,
 * and the site doesn't edit artists' review text.
 */
async function withRating(
    saved: Artist,
    rating: number | null | undefined,
): Promise<Artist> {
    if (typeof rating !== 'number' || rating === saved.rating) return saved;
    await review(saved.id, { rating });
    return { ...saved, rating, ratedAt: new Date().toISOString() };
}

export const artistClient: CatalogClient<Artist, ArtistCreate, ArtistUpdate> = {
    list: base.list,
    remove: base.remove,
    async create({ rating, ...body }) {
        return withRating(await base.create(body), rating);
    },
    async update(id, { rating, ...body }) {
        return withRating(await base.update(id, body), rating);
    },
};

export const artistKind: CatalogKind<Artist, ArtistCreate, ArtistUpdate> = {
    key: 'artists',
    noun: 'Artist',
    caption: 'Artists list',
    client: artistClient,
    href,
    label: (a) => a.name,
    columns: [
        titleColumn<Artist>('name', 'Name', href),
        {
            ...textColumn<Artist>('albums', 'Albums'),
            cell: (a) => a.albums?.length ?? 0,
        },
        ratingColumn<Artist>(),
    ],
    fields,
    toCreate: async (v) =>
        ({
            ...toRequestBody(fields, v, 'create'),
            // Required: the form will not submit without it.
            name: String(v.name).trim(),
        }) as ArtistCreate,
    toUpdate: async (v) => toRequestBody(fields, v, 'edit') as ArtistUpdate,
};

type Props = { artists?: Artist[]; isAdmin?: boolean };

/** The artists table, on the shared catalog table. */
export function ArtistsTable({ artists, isAdmin }: Props) {
    return <CatalogTable kind={artistKind} items={artists} isAdmin={isAdmin} />;
}
