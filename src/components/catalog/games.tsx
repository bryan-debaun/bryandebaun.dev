'use client';

import type {
    CreateVideoGameRequest,
    UpdateVideoGameRequest,
    VideoGame,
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
];

export const gameKind: CatalogKind<
    VideoGame,
    CreateVideoGameRequest,
    GameUpdate
> = {
    key: 'games',
    noun: 'Game',
    caption: 'Games list',
    client: catalogClient<VideoGame, CreateVideoGameRequest, GameUpdate>({
        path: 'games',
        listKey: 'videoGames',
    }),
    href,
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
    toCreate: async (v) =>
        ({
            ...toRequestBody(fields, v, 'create'),
            // Required: the form will not submit without them.
            title: String(v.title).trim(),
            platform: String(v.platform),
        }) as CreateVideoGameRequest,
    toUpdate: async (v) => toRequestBody(fields, v, 'edit') as GameUpdate,
};

type Props = { games?: VideoGame[]; isAdmin?: boolean };

export function GamesTable({ games, isAdmin }: Props) {
    return <CatalogTable kind={gameKind} items={games} isAdmin={isAdmin} />;
}
