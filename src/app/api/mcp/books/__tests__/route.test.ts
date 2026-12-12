import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const api = { listBooks: vi.fn() };
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api }) }));

import { GET } from '../route';

afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

describe('GET /api/mcp/books', () => {
    it('returns the MCP list response as sent', async () => {
        api.listBooks.mockResolvedValue({
            data: { books: [{ id: 1, title: 'Test' }], total: 1 },
        });
        const res = (await GET()) as Response;
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.total).toBe(1);
        expect(json.books[0].title).toBe('Test');
    });

    it('answers 502 with the shared error body when the client throws', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        api.listBooks.mockRejectedValue(new Error('network'));
        const res = (await GET()) as Response;
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: 'Failed to fetch from MCP' });
    });
});
