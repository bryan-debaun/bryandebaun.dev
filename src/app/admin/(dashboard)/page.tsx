import AdminNav from '@/components/admin/AdminNav';
import Tabs from '@/components/Tabs';
import { LIST_PARAMS } from '@/lib/catalog/library';
import { firstParam } from '@/lib/return-to';
import { AlbumsTable } from '@/components/catalog/albums';
import { ArtistsTable } from '@/components/catalog/artists';
import { BooksTable } from '@/components/catalog/books';
import { CreatorsTable } from '@/components/catalog/creators';
import { GamesTable } from '@/components/catalog/games';
import { MoviesTable } from '@/components/catalog/movies';
import SeriesAdmin from '@/components/catalog/SeriesAdmin';
import { requireAdminPage } from '@/lib/auth-guard';
import {
    listAlbums,
    listArtists,
    listBooks,
    listContentCreators,
    listMovies,
    listSeries,
    listVideoGames,
} from '@/lib/catalog/server';

export const dynamic = 'force-dynamic';

/** The library admin: every catalog kind, one tab each (#170). */
export default async function AdminPage({
    searchParams,
}: {
    searchParams?: Promise<{ tab?: string | string[] }>;
} = {}) {
    // SECURITY: app_metadata-based guard inside requireAdminPage(). Redirects
    // non-admins. The role is NEVER read from the user-editable metadata bag,
    // which would be a privilege-escalation bug.
    await requireAdminPage('/admin');
    const tab = firstParam((await searchParams)?.tab);

    const [
        { books },
        { movies },
        { videoGames },
        { albums },
        { artists },
        { creators },
        { series },
    ] = await Promise.all([
        listBooks(),
        listMovies(),
        listVideoGames(),
        listAlbums(),
        listArtists(),
        listContentCreators(),
        listSeries(),
    ]);

    return (
        <main className="p-6">
            <h1 className="text-2xl font-semibold mb-6">Admin</h1>
            <AdminNav />
            <section aria-label="Library">
                <Tabs
                    selectedId={tab}
                    param="tab"
                    resetParams={LIST_PARAMS}
                    tabs={[
                        {
                            id: 'books',
                            label: 'Books',
                            panel: (
                                <BooksTable
                                    books={books}
                                    series={series}
                                    isAdmin={true}
                                />
                            ),
                        },
                        {
                            id: 'movies',
                            label: 'Movies',
                            panel: (
                                <MoviesTable
                                    movies={movies}
                                    series={series}
                                    isAdmin={true}
                                />
                            ),
                        },
                        {
                            id: 'games',
                            label: 'Games',
                            panel: (
                                <GamesTable
                                    games={videoGames}
                                    series={series}
                                    isAdmin={true}
                                />
                            ),
                        },
                        {
                            id: 'music',
                            label: 'Music',
                            panel: (
                                <AlbumsTable albums={albums} isAdmin={true} />
                            ),
                        },
                        {
                            id: 'artists',
                            label: 'Artists',
                            panel: (
                                <ArtistsTable
                                    artists={artists}
                                    isAdmin={true}
                                />
                            ),
                        },
                        {
                            id: 'series',
                            label: 'Series',
                            panel: (
                                <SeriesAdmin
                                    series={series}
                                    books={books}
                                    movies={movies}
                                    games={videoGames}
                                />
                            ),
                        },
                        {
                            id: 'creators',
                            label: 'Creators',
                            panel: (
                                <CreatorsTable
                                    creators={creators}
                                    isAdmin={true}
                                />
                            ),
                        },
                    ]}
                />
            </section>
        </main>
    );
}
