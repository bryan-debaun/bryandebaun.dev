import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { MAX_TEXT } from '@/lib/lumisona/types';
import { GET } from '../route';

vi.mock('server-only', () => ({}));

const get = (query: string) =>
    GET(new NextRequest(`http://localhost/api/lumisona/speech${query}`));

describe('GET /api/lumisona/speech', () => {
    it('answers with audio the CDN may keep', async () => {
        const res = await get('?text=river');
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toBe('audio/wav');
        expect(res.headers.get('cache-control')).toContain('s-maxage');
        expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(10_000);
    });

    it('sounds different without the tones', async () => {
        const [on, off] = await Promise.all(
            ['?text=river', '?text=river&tones=0'].map(async (query) =>
                Buffer.from(await (await get(query)).arrayBuffer()),
            ),
        );
        expect(on.equals(off)).toBe(false);
    });

    it('refuses text with no words, or too much of it', async () => {
        expect((await get('?text=42')).status).toBe(400);
        expect((await get('')).status).toBe(400);
        expect((await get(`?text=${'a '.repeat(MAX_TEXT)}`)).status).toBe(400);
    });
});
