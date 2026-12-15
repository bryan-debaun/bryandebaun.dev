// The library entries an article's cards show (#203), looked up before the
// body renders: `ArticleBody` stays synchronous, and the editor's client-side
// preview can render the same body without server reads.

import {
    collectLibraryRefs,
    type LibraryEntries,
    type LibraryEntry,
    type LibraryRef,
    libraryHref,
    libraryKey,
} from '@/lib/article-directives';
import { getBook, getMovie, getVideoGame } from '@/lib/catalog/server';
import { logger } from '@/lib/logger';

const yearOf = (date: string | null | undefined): string | null =>
    date ? date.slice(0, 4) : null;

const joined = (...parts: Array<string | null | undefined>): string | null => {
    const kept = parts.filter((p): p is string => !!p && p.trim() !== '');
    return kept.length > 0 ? kept.join(' · ') : null;
};

async function entryFor(ref: LibraryRef): Promise<LibraryEntry | null> {
    const base = { ...ref, href: libraryHref(ref) };
    switch (ref.kind) {
        case 'book': {
            const book = await getBook(ref.id);
            if (!book) return null;
            const authors = (book.authors ?? []).map((a) => a.name).join(', ');
            return {
                ...base,
                title: book.title,
                detail: joined(authors, yearOf(book.publishedAt)),
                rating: book.rating ?? null,
            };
        }
        case 'movie': {
            const movie = await getMovie(ref.id);
            if (!movie) return null;
            return {
                ...base,
                title: movie.title,
                detail: yearOf(movie.releasedAt),
                rating: movie.rating ?? null,
            };
        }
        case 'game': {
            const game = await getVideoGame(ref.id);
            if (!game) return null;
            return {
                ...base,
                title: game.title,
                detail: joined(
                    game.platforms.join(', '),
                    yearOf(game.releasedAt),
                ),
                rating: game.rating ?? null,
            };
        }
    }
}

/**
 * The entries `body`'s cards refer to, by `libraryKey`. One the library
 * doesn't have is left out, and so is one that couldn't be read: a card
 * failing must not take the article down with it, so the card renders
 * nothing and the failure is logged.
 */
export async function libraryEntriesFor(body: string): Promise<LibraryEntries> {
    const refs = collectLibraryRefs(body);
    const found = await Promise.all(
        refs.map(async (ref) => {
            try {
                return await entryFor(ref);
            } catch (error) {
                logger.warn('article card: library read failed', {
                    ref: libraryKey(ref),
                    error:
                        error instanceof Error ? error.message : String(error),
                });
                return null;
            }
        }),
    );
    return Object.fromEntries(
        found
            .filter((entry): entry is LibraryEntry => entry !== null)
            .map((entry) => [libraryKey(entry), entry]),
    );
}
