import { ItemStatus } from '@bryandebaun/mcp-client';
import { unstable_rethrow } from 'next/navigation';
import { listBooks, listMovies, listVideoGames } from '@/lib/catalog/server';
import { getShowcaseRepos } from '@/lib/github';
import { logger } from '@/lib/logger';
import { listRecentPublishedArticles } from '@/lib/services/articles';

/** Everything the home page's Now grid shows, read once on the server. */
export type HomeData = Awaited<ReturnType<typeof loadHomeData>>;

/**
 * A failed source becomes its fallback, so one outage hides one tile instead
 * of failing the page.
 */
async function settle<T>(source: string, p: Promise<T>, fallback: T) {
    try {
        return await p;
    } catch (err) {
        unstable_rethrow(err);
        logger.warn(`home: ${source} unavailable; hiding its tile`, {
            error: err instanceof Error ? err.message : String(err),
        });
        return fallback;
    }
}

export async function loadHomeData(now = new Date()) {
    const [articles, repos, books, movies, games] = await Promise.all([
        settle('articles', listRecentPublishedArticles(1), []),
        settle(
            'github',
            getShowcaseRepos('bryan-debaun', { revalidateSeconds: 86400 }),
            [],
        ),
        settle(
            'books',
            listBooks().then((r) => r.books),
            [],
        ),
        settle(
            'movies',
            listMovies().then((r) => r.movies),
            [],
        ),
        settle(
            'games',
            listVideoGames().then((r) => r.videoGames),
            [],
        ),
    ]);

    const year = now.getFullYear();
    const ratedThisYear = [...books, ...movies, ...games].filter(
        (i) => i.ratedAt && new Date(i.ratedAt).getFullYear() === year,
    ).length;

    const reading = books
        .filter((b) => b.status === ItemStatus.IN_PROGRESS)
        .map((b) => ({
            id: b.id,
            title: b.title,
            author: b.authors?.[0]?.name ?? null,
        }));

    // The MCP server is the site's one real cross-repo dependency; feature it
    // when GitHub lists it, else the first showcase repo.
    const project =
        repos.find((r) => r.name === 'mcp-server') ?? repos.at(0) ?? null;

    return {
        article: articles.at(0) ?? null,
        project,
        reading,
        library: {
            year,
            books: books.length,
            movies: movies.length,
            games: games.length,
            ratedThisYear,
        },
    };
}
