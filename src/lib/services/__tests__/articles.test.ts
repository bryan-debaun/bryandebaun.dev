import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const listArticles = vi.fn();
const getArticle = vi.fn();

vi.mock('@/lib/mcp', () => ({
    createApi: () => ({ api: { listArticles, getArticle } }),
}));

// Keep the real ArticleStatus/ArticleReadStatus enums so the service's
// status comparisons behave as in production.
vi.mock('@bryandebaun/mcp-client', async (importOriginal) => {
    const actual =
        await importOriginal<typeof import('@bryandebaun/mcp-client')>();
    return actual;
});

import {
    getArticleBySlug,
    listPublishedArticles,
    listRecentPublishedArticles,
} from '@/lib/services/articles';

const published = {
    id: 1,
    slug: 'cptsd',
    title: 'CPTSD',
    body: '# CPTSD\n\nBody.',
    status: 'published',
    tags: ['mental-health'],
    publishedAt: '2026-01-29T00:00:00.000Z',
    createdAt: '2026-01-29T00:00:00.000Z',
    updatedAt: '2026-01-29T00:00:00.000Z',
};

beforeEach(() => {
    listArticles.mockReset();
    getArticle.mockReset();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('listPublishedArticles', () => {
    it('requests published-only and returns the articles', async () => {
        listArticles.mockResolvedValue({
            data: { articles: [published], total: 1 },
        });
        const result = await listPublishedArticles();
        expect(listArticles).toHaveBeenCalledWith({ status: 'published' });
        expect(result).toHaveLength(1);
        expect(result[0].slug).toBe('cptsd');
    });

    it('throws an UpstreamError when the API throws (never an empty list)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        listArticles.mockRejectedValue(new Error('network down'));
        await expect(listPublishedArticles()).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 502,
            operation: 'listPublishedArticles',
        });
    });

    it('throws when the upstream returns HTML (e.g. a Cloudflare challenge)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        listArticles.mockResolvedValue({ data: '<!doctype html><p>challenge' });
        await expect(listPublishedArticles()).rejects.toThrow(
            /unexpected response shape/,
        );
    });

    // #163: a response without an articles list is malformed, so it fails
    // like any other upstream error instead of reading as "nothing published".
    it('treats a payload without an articles list as a failure, not an empty list', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        listArticles.mockResolvedValue({ data: {} });
        await expect(listPublishedArticles()).rejects.toMatchObject({
            name: 'UpstreamError',
        });
    });
});

describe('listRecentPublishedArticles', () => {
    const make = (slug: string, publishedAt: string | null) => ({
        ...published,
        slug,
        title: slug,
        publishedAt,
    });

    it('sorts newest-first', async () => {
        listArticles.mockResolvedValue({
            data: {
                articles: [
                    make('old', '2024-01-01T00:00:00.000Z'),
                    make('new', '2026-01-01T00:00:00.000Z'),
                    make('mid', '2025-01-01T00:00:00.000Z'),
                ],
                total: 3,
            },
        });
        const result = await listRecentPublishedArticles();
        expect(result.map((a) => a.slug)).toEqual(['new', 'mid', 'old']);
    });

    it('caps the result at the limit (default 5)', async () => {
        listArticles.mockResolvedValue({
            data: {
                articles: Array.from({ length: 8 }, (_, i) =>
                    make(`a${i}`, `2026-01-0${i + 1}T00:00:00.000Z`),
                ),
                total: 8,
            },
        });
        const result = await listRecentPublishedArticles();
        expect(result).toHaveLength(5);
    });

    it('returns all when fewer than the limit', async () => {
        listArticles.mockResolvedValue({
            data: {
                articles: [
                    make('a', '2026-01-01T00:00:00.000Z'),
                    make('b', '2026-01-02T00:00:00.000Z'),
                ],
                total: 2,
            },
        });
        const result = await listRecentPublishedArticles();
        expect(result).toHaveLength(2);
    });

    it('sorts articles without publishedAt last', async () => {
        listArticles.mockResolvedValue({
            data: {
                articles: [
                    make('no-date', null),
                    make('dated', '2026-01-01T00:00:00.000Z'),
                ],
                total: 2,
            },
        });
        const result = await listRecentPublishedArticles();
        expect(result.map((a) => a.slug)).toEqual(['dated', 'no-date']);
    });
});

describe('getArticleBySlug', () => {
    it('returns a published article', async () => {
        getArticle.mockResolvedValue({ data: published });
        const result = await getArticleBySlug('cptsd');
        expect(getArticle).toHaveBeenCalledWith('cptsd', {
            status: 'published',
        });
        expect(result?.slug).toBe('cptsd');
    });

    it('returns null for a non-published article (defensive)', async () => {
        getArticle.mockResolvedValue({
            data: { ...published, status: 'draft' },
        });
        const result = await getArticleBySlug('cptsd');
        expect(result).toBeNull();
    });

    it('returns null when the upstream answers 404', async () => {
        getArticle.mockRejectedValue(
            Object.assign(new Error('not found'), {
                response: { status: 404 },
            }),
        );
        const result = await getArticleBySlug('missing');
        expect(result).toBeNull();
    });

    it('throws an UpstreamError carrying the status for other failures', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        getArticle.mockRejectedValue(
            Object.assign(new Error('Service Unavailable'), {
                response: { status: 503 },
            }),
        );
        await expect(getArticleBySlug('cptsd')).rejects.toMatchObject({
            name: 'UpstreamError',
            status: 503,
        });
    });
});
