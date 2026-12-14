import type { Metadata } from 'next';
import MediaIntro from './MediaIntro';
import { unstable_rethrow } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Series } from '@bryandebaun/mcp-client';
import { AlbumsTable } from '@/components/catalog/albums';
import { BooksTable } from '@/components/catalog/books';
import { CreatorsTable } from '@/components/catalog/creators';
import { GamesTable } from '@/components/catalog/games';
import { MoviesTable } from '@/components/catalog/movies';
import {
    listAlbums,
    listBooks,
    listContentCreators,
    listMovies,
    listSeries,
    listVideoGames,
} from '@/lib/catalog/server';
import PublicBets from '@/components/PublicBets';
import TabLoadError from '@/components/TabLoadError';
import Tabs from '@/components/Tabs';
import { LIST_PARAMS } from '@/lib/catalog/library';
import { firstParam } from '@/lib/return-to';
import { logger } from '@/lib/logger';
import {
    getPublicBetAnalytics,
    listPublicBets,
} from '@/lib/services/public-bets';

export const metadata: Metadata = {
    title: 'Media | Bryan DeBaun',
    description:
        'Books, movies, games and music Bryan DeBaun is into, with personal ratings, and the creators he follows.',
};

export const dynamic = 'force-dynamic';

function Empty({ what }: { what: string }) {
    return (
        <p className="text-sm text-muted-foreground">
            No {what} to show just yet. Check back soon.
        </p>
    );
}

type Loaded<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** Load one tab's data; a failure is kept, so only that tab shows it. */
async function load<T>(source: string, p: Promise<T>): Promise<Loaded<T>> {
    try {
        return { ok: true, value: await p };
    } catch (error) {
        unstable_rethrow(error);
        logger.warn(`media: ${source} unavailable; showing its tab's error`, {
            error: error instanceof Error ? error.message : String(error),
        });
        return { ok: false, error };
    }
}

/** A tab's panel: its error, its empty state, or the list itself. */
function panel<T>(
    loaded: Loaded<T[]>,
    what: string,
    render: (items: T[]) => ReactNode,
): ReactNode {
    if (!loaded.ok) return <TabLoadError what={what} />;
    return loaded.value.length ? render(loaded.value) : <Empty what={what} />;
}

export default async function Page({
    searchParams,
}: {
    searchParams?: Promise<{ tab?: string | string[] }>;
} = {}) {
    const tab = firstParam((await searchParams)?.tab);
    const [books, movies, games, albums, creators, bets, betAnalytics, series] =
        await Promise.all([
            load(
                'books',
                listBooks().then((r) => r.books),
            ),
            load(
                'movies',
                listMovies().then((r) => r.movies),
            ),
            load(
                'games',
                listVideoGames().then((r) => r.videoGames),
            ),
            load(
                'albums',
                listAlbums().then((r) => r.albums),
            ),
            load(
                'creators',
                listContentCreators().then((r) => r.creators),
            ),
            load('bets', listPublicBets()),
            load('bet analytics', getPublicBetAnalytics()),
            load(
                'series',
                listSeries().then((r) => r.series),
            ),
        ]);

    // Without series the lists still show, one row per entry (#195).
    const seriesOf = (kind: Series['kind']) =>
        series.ok ? series.value.filter((s) => s.kind === kind) : undefined;

    // Every source failed: the data service is down, not one list. The route's
    // error boundary says so better than six tabs of the same message.
    const sources = [books, movies, games, albums, creators, bets];
    const failures = sources.filter(
        (l): l is { ok: false; error: unknown } => !l.ok,
    );
    if (failures.length === sources.length) throw failures[0].error;

    const tabs = [
        {
            id: 'books',
            label: 'Books',
            panel: panel(books, 'books', (items) => (
                <BooksTable books={items} series={seriesOf('book')} />
            )),
        },
        {
            id: 'movies',
            label: 'Movies',
            panel: panel(movies, 'movies', (items) => (
                <MoviesTable movies={items} series={seriesOf('movie')} />
            )),
        },
        {
            id: 'games',
            label: 'Games',
            panel: panel(games, 'games', (items) => (
                <GamesTable games={items} series={seriesOf('videogame')} />
            )),
        },
        {
            id: 'music',
            label: 'Music',
            panel: panel(albums, 'music', (items) => (
                <AlbumsTable albums={items} />
            )),
        },
        {
            id: 'creators',
            label: 'Creators',
            panel: panel(creators, 'creators', (items) => (
                <CreatorsTable creators={items} />
            )),
        },
        {
            id: 'bets',
            label: 'Bets',
            // The scoreboard is extra: without it the bets still show.
            panel: bets.ok ? (
                <PublicBets
                    bets={bets.value}
                    analytics={betAnalytics.ok ? betAnalytics.value : null}
                />
            ) : (
                <TabLoadError what="bets" />
            ),
        },
    ];

    return (
        <div className="pb-8 pt-4 md:pt-10">
            <MediaIntro />

            <Tabs
                tabs={tabs}
                selectedId={tab}
                param="tab"
                resetParams={LIST_PARAMS}
            />
        </div>
    );
}
