'use client';

import type {
    CreateMovieRequest,
    Movie,
    UpdateMovieRequest,
    Series,
} from '@bryandebaun/mcp-client';
import CatalogTable, { type CatalogKind } from './CatalogTable';
import { toRequestBody, type FieldSpec } from './CatalogForm';
import {
    ratingColumn,
    statusColumn,
    statusDetail,
    titleColumn,
} from './columns';
import { catalogClient } from '@/lib/catalog/client';

type MovieUpdate = Omit<UpdateMovieRequest, 'id'>;

const href = (m: Movie) => `/movies/${m.id}`;

const fields: FieldSpec[] = [
    { type: 'text', name: 'title', label: 'Title', required: true },
    { type: 'status' },
    { type: 'textarea', name: 'description', label: 'Description' },
    { type: 'date', name: 'releasedAt', label: 'Released' },
    { type: 'text', name: 'imdbId', label: 'IMDb ID' },
    { type: 'rating' },
    { type: 'series' },
];

export const movieKind: CatalogKind<Movie, CreateMovieRequest, MovieUpdate> = {
    key: 'movies',
    noun: 'Movie',
    caption: 'Movies list',
    seriesKind: 'movie',
    client: catalogClient<Movie, CreateMovieRequest, MovieUpdate>({
        path: 'movies',
        listKey: 'movies',
    }),
    href,
    date: (x) => x.releasedAt,
    dateLabel: 'Released',
    label: (m) => m.title,
    columns: [
        titleColumn<Movie>('title', 'Title', href, (m) => [statusDetail(m)]),
        ratingColumn<Movie>(),
        statusColumn<Movie>(),
    ],
    fields,
    toCreate: async (v) =>
        ({
            ...toRequestBody(fields, v, 'create'),
            // Required: the form will not submit without it.
            title: String(v.title).trim(),
        }) as CreateMovieRequest,
    toUpdate: async (v) => toRequestBody(fields, v, 'edit') as MovieUpdate,
};

type Props = { movies?: Movie[]; series?: Series[]; isAdmin?: boolean };

export function MoviesTable({ movies, series, isAdmin }: Props) {
    return (
        <CatalogTable
            kind={movieKind}
            items={movies}
            series={series}
            isAdmin={isAdmin}
        />
    );
}
