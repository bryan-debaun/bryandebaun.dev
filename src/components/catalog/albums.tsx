'use client';

import {
    AlbumType,
    type Album,
    type AlbumDraft,
    type Artist,
    type CreateAlbumRequest,
    type CreateArtistRequest,
    type UpdateAlbumRequest,
} from '@bryandebaun/mcp-client';
import CatalogTable, { type CatalogKind } from './CatalogTable';
import { initialValues, toRequestBody, type FieldSpec } from './CatalogForm';
import {
    NameLinks,
    type CatalogColumn,
    ratingColumn,
    statusColumn,
    statusDetail,
    titleColumn,
    wideOnly,
} from './columns';
import { catalogClient, idsByName } from '@/lib/catalog/client';
import {
    albumDraftValues,
    fetchDraft,
    fetchSuggestions,
    type TitleLookup,
} from '@/lib/catalog/lookup';
import { isSpotifyAlbum } from '@/lib/catalog/music';

/**
 * Albums, EPs, singles, compilations and live records (#205), each crediting
 * its artists. Artists are typed by name, the way a book's authors are.
 */

const href = (a: Album) => `/albums/${a.id}`;
export const artistHref = (id: number) => `/artists/${id}`;

/** How each album type reads. */
export const ALBUM_TYPE_LABELS: Readonly<Record<AlbumType, string>> = {
    [AlbumType.ALBUM]: 'Album',
    [AlbumType.EP]: 'EP',
    [AlbumType.SINGLE]: 'Single',
    [AlbumType.COMPILATION]: 'Compilation',
    [AlbumType.LIVE]: 'Live',
};

/** The year of an ISO date, or nothing. */
export const yearOf = (iso?: string | null) =>
    iso && /^\d{4}/.test(iso) ? iso.slice(0, 4) : undefined;

const artistsColumn: CatalogColumn<Album> = {
    id: 'artists',
    header: 'Artist',
    meta: wideOnly,
    cell: (a) => <NameLinks people={a.artists ?? []} href={artistHref} />,
};

const yearColumn: CatalogColumn<Album> = {
    id: 'year',
    header: 'Year',
    meta: {
        headerClassName: wideOnly.headerClassName,
        cellClassName: `${wideOnly.cellClassName} text-muted-foreground`,
    },
    cell: (a) => yearOf(a.releasedAt) ?? '–',
};

const fields: FieldSpec[] = [
    { type: 'text', name: 'title', label: 'Title', required: true },
    { type: 'status' },
    {
        type: 'choice',
        name: 'albumType',
        label: 'Type',
        options: Object.values(AlbumType),
        labels: ALBUM_TYPE_LABELS,
    },
    {
        type: 'tags',
        name: 'artists',
        label: 'Artists',
        hint: 'Press Enter to add. Existing artists are matched by name; new names create a new artist.',
    },
    { type: 'date', name: 'releasedAt', label: 'Released' },
    { type: 'textarea', name: 'description', label: 'Description' },
    { type: 'url', name: 'coverUrl', label: 'Cover image URL' },
    { type: 'text', name: 'spotifyId', label: 'Spotify link or ID' },
    {
        type: 'text',
        name: 'musicbrainzId',
        label: 'MusicBrainz release group ID',
    },
    { type: 'text', name: 'upc', label: 'Barcode (UPC or EAN)' },
    { type: 'rating' },
];

const artists = catalogClient<Artist, CreateArtistRequest>({
    path: 'artists',
    listKey: 'artists',
});

/**
 * MusicBrainz, through the admin routes (#205, mcp-server#285). A pasted
 * Spotify link is looked up too, by the barcode Spotify has for it
 * (mcp-server#284). Saving with a MusicBrainz id fetches the track list.
 */
const lookup: TitleLookup = {
    sourceName: 'MusicBrainz',
    sourceUrl: 'https://musicbrainz.org',
    notice: 'Covers from the Cover Art Archive.',
    suggest: (q, signal) => fetchSuggestions('albums', q, signal),
    lookup: async (id) =>
        albumDraftValues(await fetchDraft<AlbumDraft>('albums', 'id', id)),
    byField: {
        name: 'spotifyId',
        invalid: (v) =>
            isSpotifyAlbum(v) ? null : "That isn't a Spotify album link or ID.",
        notFound:
            'MusicBrainz has no album with the barcode Spotify gives for that one.',
    },
};

export const albumKind: CatalogKind<
    Album,
    CreateAlbumRequest,
    UpdateAlbumRequest
> = {
    key: 'albums',
    noun: 'Album',
    caption: 'Albums list',
    client: catalogClient<Album, CreateAlbumRequest, UpdateAlbumRequest>({
        path: 'albums',
        listKey: 'albums',
    }),
    href,
    label: (a) => a.title,
    date: (a) => a.releasedAt,
    dateLabel: 'Released',
    columns: [
        titleColumn<Album>('title', 'Title', href, (a) => [
            a.artists?.map((x) => x.name).join(', '),
            yearOf(a.releasedAt),
            statusDetail(a),
        ]),
        artistsColumn,
        yearColumn,
        ratingColumn<Album>(),
        statusColumn<Album>(),
    ],
    fields,
    lookup,
    toValues: (a) => ({
        ...initialValues(fields, a),
        artists: (a.artists ?? []).map((x) => x.name),
    }),
    async toCreate(values) {
        const artistIds = await idsByName(artists, values.artists as string[]);
        return {
            ...toRequestBody(fields, values, 'create'),
            // Required: the form will not submit without it.
            title: String(values.title).trim(),
            ...(artistIds.length ? { artistIds } : {}),
        } as CreateAlbumRequest;
    },
    async toUpdate(values) {
        // Always sent on edit, so removing every artist clears them.
        const artistIds = await idsByName(artists, values.artists as string[]);
        return {
            ...toRequestBody(fields, values, 'edit'),
            artistIds,
        } as UpdateAlbumRequest;
    },
};

type Props = { albums?: Album[]; isAdmin?: boolean };

/** The albums table, on the shared catalog table. */
export function AlbumsTable({ albums, isAdmin }: Props) {
    return <CatalogTable kind={albumKind} items={albums} isAdmin={isAdmin} />;
}
