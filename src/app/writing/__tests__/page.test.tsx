import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const listRecentPublishedArticles = vi.fn();
const getArticleBySlug = vi.fn();
vi.mock('@/lib/services/articles', () => ({
    listRecentPublishedArticles: () => listRecentPublishedArticles(),
    getArticleBySlug: (slug: string) => getArticleBySlug(slug),
}));

// The page looks up its library cards' entries (#203); the real reads are
// server-only and covered in `article-library.test.ts`.
const libraryEntriesFor = vi.fn();
vi.mock('@/lib/services/article-library', () => ({
    libraryEntriesFor: (body: string) => libraryEntriesFor(body),
}));

const notFound = vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
});
vi.mock('next/navigation', () => ({
    notFound: () => notFound(),
}));

const article = {
    id: 1,
    slug: 'cptsd',
    title: 'CPTSD — Thoughts',
    summary: 'A living document.',
    body: '# CPTSD — Thoughts\n\nThe body paragraph.',
    status: 'published',
    tags: ['mental-health'],
    publishedAt: '2026-01-29T00:00:00.000Z',
    createdAt: '2026-01-29T00:00:00.000Z',
    updatedAt: '2026-01-29T00:00:00.000Z',
};

beforeEach(() => {
    listRecentPublishedArticles.mockReset();
    getArticleBySlug.mockReset();
    notFound.mockClear();
    libraryEntriesFor.mockReset();
    libraryEntriesFor.mockResolvedValue({});
});

afterEach(() => {
    vi.resetModules();
});

describe('Writing list page', () => {
    it('renders a published article card with title and summary', async () => {
        listRecentPublishedArticles.mockResolvedValue([article]);
        const { default: Writing } = await import('../page');
        render(await Writing());
        const link = screen.getByRole('link', { name: /CPTSD — Thoughts/ });
        expect(link).toHaveAttribute('href', '/writing/cptsd');
        expect(
            screen.getByRole('heading', { name: 'CPTSD — Thoughts' }),
        ).toBeInTheDocument();
        expect(screen.getByText('A living document.')).toBeInTheDocument();
    });

    it('shows an empty state when there are no articles', async () => {
        listRecentPublishedArticles.mockResolvedValue([]);
        const { default: Writing } = await import('../page');
        render(await Writing());
        expect(screen.getByText('No notes yet.')).toBeInTheDocument();
    });
});

describe('Writing detail page', () => {
    it('renders the title once and the article body', async () => {
        getArticleBySlug.mockResolvedValue(article);
        const { default: WritingPage } = await import('../[slug]/page');
        render(
            await WritingPage({
                params: Promise.resolve({ slug: 'cptsd' }),
            }),
        );

        // Page renders its own canonical <h1>; the duplicate leading H1 in the
        // body is stripped by ArticleBody, so there is exactly one h1.
        const headings = screen.getAllByRole('heading', { level: 1 });
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent('CPTSD — Thoughts');
        expect(screen.getByText('The body paragraph.')).toBeInTheDocument();
    });

    it('renders the library cards from the entries it looked up (#203)', async () => {
        const body = 'Read this:\n\n::book{id=82}';
        getArticleBySlug.mockResolvedValue({ ...article, body });
        libraryEntriesFor.mockResolvedValue({
            'book:82': {
                kind: 'book',
                id: 82,
                title: 'The Dispossessed',
                href: '/books/82',
                detail: null,
                rating: null,
            },
        });
        const { default: WritingPage } = await import('../[slug]/page');
        render(
            await WritingPage({
                params: Promise.resolve({ slug: 'cptsd' }),
            }),
        );

        expect(libraryEntriesFor).toHaveBeenCalledWith(body);
        expect(
            screen.getByRole('link', { name: /The Dispossessed/ }),
        ).toHaveAttribute('href', '/books/82');
    });

    it('calls notFound() when the article is missing', async () => {
        getArticleBySlug.mockResolvedValue(null);
        const { default: WritingPage } = await import('../[slug]/page');
        await expect(
            WritingPage({ params: Promise.resolve({ slug: 'missing' }) }),
        ).rejects.toThrow('NEXT_NOT_FOUND');
        expect(notFound).toHaveBeenCalled();
    });
});
