'use client';

import type {
    CreateMovieRequest,
    Movie,
    MovieDraft,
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
import {
    fetchDraft,
    fetchSuggestions,
    movieDraftValues,
    type TitleLookup,
} from '@/lib/catalog/lookup';

type MovieUpdate = Omit<UpdateMovieRequest, 'id'>;

const href = (m: Movie) => `/movies/${m.id}`;

const fields: FieldSpec[] = [
    { type: 'text', name: 'title', label: 'Title', required: true },
    { type: 'status' },
    { type: 'textarea', name: 'description', label: 'Description' },
    { type: 'date', name: 'releasedAt', label: 'Released' },
    { type: 'text', name: 'imdbId', label: 'IMDb ID' },
    { type: 'text', name: 'tmdbId', label: 'TMDB ID' },
    { type: 'rating' },
    { type: 'series' },
];

/**
 * TMDB, through the admin routes (#213). Its terms ask for the credit and
 * the notice wherever its data is shown.
 */
const lookup: TitleLookup = {
    sourceName: 'TMDB',
    sourceUrl: 'https://www.themoviedb.org',
    notice: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
    suggest: (q, signal) => fetchSuggestions('movies', q, signal),
    lookup: async (id) =>
        movieDraftValues(await fetchDraft<MovieDraft>('movies', 'tmdbId', id)),
};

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
    lookup,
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
