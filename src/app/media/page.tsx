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
    title: 'Media | Bryan DeBaun',
    description:
        'Books, movies and games Bryan DeBaun is into, with personal ratings, and the creators he follows.',
};

export const dynamic = 'force-dynamic';

function Empty({ what }: { what: string }) {
    return (
        <p className="text-sm text-muted-foreground">
            No {what} to show just yet. Check back soon.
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
        <div className="pb-8 pt-4 md:pt-10">
            <header className="mb-10">
                <h1 className="eyebrow font-normal leading-normal">Media</h1>
                <p className="mt-6 max-w-3xl text-[clamp(1.35rem,2.6vw,1.9rem)] font-medium leading-snug tracking-tight">
                    The books, movies and games I&apos;ve been into, plus the
                    creators I follow.
                </p>
            </header>

            <Tabs tabs={tabs} />
        </div>
    );
}
