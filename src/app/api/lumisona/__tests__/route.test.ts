import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { MAX_TEXT } from '@/lib/lumisona/types';
import { GET } from '../route';

vi.mock('server-only', () => ({}));

const get = (query: string) =>
    GET(new NextRequest(`http://localhost/api/lumisona${query}`));

describe('GET /api/lumisona', () => {
    it('translates the text and lets the CDN keep the answer', async () => {
        const res = get('?text=river');
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toContain('s-maxage');
        expect((await res.json()).words).toEqual([
            { word: 'river', ipa: 'ri3fœr', guessed: false },
        ]);
    });

    it('answers no text with no words', async () => {
        expect(await get('').json()).toEqual({ words: [], skipped: [] });
    });

    it('refuses text over the limit', () => {
        expect(get(`?text=${'a'.repeat(MAX_TEXT + 1)}`).status).toBe(400);
    });
});
