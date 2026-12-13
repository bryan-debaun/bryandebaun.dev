import type { Metadata } from 'next';
import { BooksTable } from '@/components/catalog/books';
import { CreatorsTable } from '@/components/catalog/creators';
import { GamesTable } from '@/components/catalog/games';
import { MoviesTable } from '@/components/catalog/movies';
import {
    listBooks,
    listContentCreators,
    listMovies,
    listVideoGames,
} from '@/lib/catalog/server';
import PublicBets from '@/components/PublicBets';
import Tabs from '@/components/Tabs';
import {
    getPublicBetAnalytics,
    listPublicBets,
} from '@/lib/services/public-bets';

export const metadata: Metadata = {
    title: 'Media — Bryan DeBaun',
    description:
        'Books, movies and games Bryan DeBaun is into, with personal ratings, and the creators he follows.',
};

export const dynamic = 'force-dynamic';

function Empty({ what }: { what: string }) {
    return (
        <p className="text-sm text-[var(--color-norwegian-700)] dark:text-[var(--color-white)]">
            No {what} to show just yet — check back soon.
        </p>
    );
}

export default async function Page() {
    const [
        { books },
        { movies },
        { videoGames },
        { creators },
        bets,
        betAnalytics,
    ] = await Promise.all([
        listBooks(),
        listMovies(),
        listVideoGames(),
        listContentCreators(),
        listPublicBets(),
        getPublicBetAnalytics(),
    ]);

    const tabs = [
        {
            id: 'books',
            label: 'Books',
            panel: books.length ? (
                <BooksTable books={books} />
            ) : (
                <Empty what="books" />
            ),
        },
        {
            id: 'movies',
            label: 'Movies',
            panel: movies.length ? (
                <MoviesTable movies={movies} />
            ) : (
                <Empty what="movies" />
            ),
        },
        {
            id: 'games',
            label: 'Games',
            panel: videoGames.length ? (
                <GamesTable games={videoGames} />
            ) : (
                <Empty what="games" />
            ),
        },
        {
            id: 'creators',
            label: 'Creators',
            panel: creators.length ? (
                <CreatorsTable creators={creators} />
            ) : (
                <Empty what="creators" />
            ),
        },
        {
            id: 'bets',
            label: 'Bets',
            panel: <PublicBets bets={bets} analytics={betAnalytics} />,
        },
    ];

    return (
        <main className="p-6">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-semibold w-full text-center">
                    Media
                </h1>
            </div>

            <Tabs tabs={tabs} />
        </main>
    );
}
