import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('server-only', () => ({}));
const api = { getAuthor: vi.fn() };
vi.mock('@/lib/mcp', () => ({ createApi: () => ({ api }) }));

import { GET } from '../route';

const call = (id = '1') =>
    GET(new NextRequest('http://localhost/api/mcp/authors/' + id), {
        params: Promise.resolve({ id }),
    }) as Promise<Response>;

afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

describe('GET /api/mcp/authors/[id]', () => {
    it('returns the author from the MCP client', async () => {
        api.getAuthor.mockResolvedValue({ data: { id: 1, name: 'Test' } });
        const res = await call();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ id: 1, name: 'Test' });
        expect(api.getAuthor).toHaveBeenCalledWith(1);
    });

    it('answers 404 when the MCP server has no such author', async () => {
        api.getAuthor.mockRejectedValue(
            Object.assign(new Error('Not Found'), {
                response: { status: 404 },
            }),
        );
        const res = await call('999');
        expect(res.status).toBe(404);
    });

    it('answers 502 with the shared error body when the client throws', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        api.getAuthor.mockRejectedValue(new Error('network'));
        const res = await call();
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: 'Failed to fetch from MCP' });
    });

    it('answers 502 when the upstream returns HTML (Cloudflare challenge)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        api.getAuthor.mockResolvedValue({
            data: '<!DOCTYPE html><html><body>Just a moment...</body></html>',
        });
        const res = await call();
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: 'Failed to fetch from MCP' });
    });
});
