import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BooksTable } from '@/components/catalog/books';
import { listBooks } from '@/lib/catalog/server';
import PublicBets from '@/components/PublicBets';
import Tabs from '@/components/Tabs';
import {
    getPublicBetAnalytics,
    listPublicBets,
} from '@/lib/services/public-bets';

export const metadata: Metadata = {
    title: 'Media — Bryan DeBaun',
    description:
        'Books Bryan DeBaun is reading, with personal ratings and short notes.',
};

export const dynamic = 'force-dynamic';

type MediaTab = {
    id: string;
    label: string;
    panel: ReactNode;
    // Tabs flagged `comingSoon` are kept in the data path but not rendered until
    // they have real content. Flip to `false` (or remove the flag) to re-enable.
    comingSoon?: boolean;
};

export default async function Page() {
    const { books } = await listBooks();

    const [bets, betAnalytics] = await Promise.all([
        listPublicBets(),
        getPublicBetAnalytics(),
    ]);

    const hasBooks = Boolean(books && books.length > 0);

    const allTabs: MediaTab[] = [
        {
            id: 'books',
            label: 'Books',
            panel: hasBooks ? (
                <BooksTable books={books} />
            ) : (
                <p className="text-sm text-[var(--color-norwegian-700)] dark:text-[var(--color-white)]">
                    No books to show just yet — check back soon.
                </p>
            ),
        },
        {
            id: 'bets',
            label: 'Bets',
            panel: <PublicBets bets={bets} analytics={betAnalytics} />,
        },
        {
            id: 'movies',
            label: 'Movies',
            comingSoon: true,
            panel: (
                <div className="prose">
                    <p>
                        Coming soon — a list of movies I like and short notes.
                    </p>
                </div>
            ),
        },
        {
            id: 'games',
            label: 'Games',
            comingSoon: true,
            panel: (
                <div className="prose">
                    <p>
                        Coming soon — favorite video games and platform notes.
                    </p>
                </div>
            ),
        },
        {
            id: 'creators',
            label: 'Creators',
            comingSoon: true,
            panel: (
                <div className="prose">
                    <p>Coming soon — content creators I follow and why.</p>
                </div>
            ),
        },
    ];

    // Show all media-type tabs (Books + the "Coming soon" placeholders) so the
    // planned categories are visible.
    const tabs = allTabs.map(({ comingSoon: _comingSoon, ...t }) => t);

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
