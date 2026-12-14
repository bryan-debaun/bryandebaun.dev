'use client';

import type {
    CreateVideoGameRequest,
    UpdateVideoGameRequest,
    VideoGame,
    VideoGameDraft,
    Series,
} from '@bryandebaun/mcp-client';
import CatalogTable, { type CatalogKind } from './CatalogTable';
import { toRequestBody, type FieldSpec } from './CatalogForm';
import {
    ratingColumn,
    statusColumn,
    statusDetail,
    textColumn,
    titleColumn,
    wideOnly,
} from './columns';
import { catalogClient } from '@/lib/catalog/client';
import {
    fetchDraft,
    fetchSuggestions,
    gameDraftValues,
    type TitleLookup,
} from '@/lib/catalog/lookup';

type GameUpdate = Omit<UpdateVideoGameRequest, 'id'>;

const href = (g: VideoGame) => `/games/${g.id}`;

const fields: FieldSpec[] = [
    { type: 'text', name: 'title', label: 'Title', required: true },
    {
        type: 'choice',
        name: 'platform',
        label: 'Platform',
        // The values the server accepts (mcp-server src/kinds/videogames).
        options: ['PlayStation', 'Xbox', 'PC'],
        required: true,
    },
    { type: 'status' },
    { type: 'textarea', name: 'description', label: 'Description' },
    { type: 'date', name: 'releasedAt', label: 'Released' },
    { type: 'text', name: 'igdbId', label: 'IGDB ID' },
    { type: 'rating' },
    { type: 'series' },
];

/** IGDB, through the admin routes (#213). */
const lookup: TitleLookup = {
    sourceName: 'IGDB',
    sourceUrl: 'https://www.igdb.com',
    suggest: (q, signal) => fetchSuggestions('games', q, signal),
    lookup: async (id) =>
        gameDraftValues(
            await fetchDraft<VideoGameDraft>('games', 'igdbId', id),
        ),
};

export const gameKind: CatalogKind<
    VideoGame,
    CreateVideoGameRequest,
    GameUpdate
> = {
    key: 'games',
    noun: 'Game',
    caption: 'Games list',
    seriesKind: 'videogame',
    client: catalogClient<VideoGame, CreateVideoGameRequest, GameUpdate>({
        path: 'games',
        listKey: 'videoGames',
    }),
    href,
    date: (x) => x.releasedAt,
    dateLabel: 'Released',
    label: (g) => g.title,
    columns: [
        titleColumn<VideoGame>('title', 'Title', href, (g) => [
            g.platform,
            statusDetail(g),
        ]),
        textColumn<VideoGame>('platform', 'Platform', wideOnly),
        ratingColumn<VideoGame>(),
        statusColumn<VideoGame>(),
    ],
    fields,
    lookup,
    toCreate: async (v) =>
        ({
            ...toRequestBody(fields, v, 'create'),
            // Required: the form will not submit without them.
            title: String(v.title).trim(),
            platform: String(v.platform),
        }) as CreateVideoGameRequest,
    toUpdate: async (v) => toRequestBody(fields, v, 'edit') as GameUpdate,
};

type Props = { games?: VideoGame[]; series?: Series[]; isAdmin?: boolean };

export function GamesTable({ games, series, isAdmin }: Props) {
    return (
        <CatalogTable
            kind={gameKind}
            items={games}
            series={series}
            isAdmin={isAdmin}
        />
    );
}
