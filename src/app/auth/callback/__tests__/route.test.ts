import { beforeEach, describe, expect, it, vi } from 'vitest';

const exchangeCodeForSession = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(async () => ({ auth: { exchangeCodeForSession } })),
}));

import { GET } from '../route';

async function land(query: string) {
    const res = await GET(
        new Request(`https://bryandebaun.dev/auth/callback?${query}`),
    );
    return new URL(res.headers.get('location') ?? '');
}

describe('GET /auth/callback', () => {
    beforeEach(() => {
        exchangeCodeForSession.mockReset();
        exchangeCodeForSession.mockResolvedValue({ error: null });
    });

    it('signs in and goes to the page in ?next=', async () => {
        const to = await land('code=abc&next=%2Fmedia%3Ftab%3Dgames');
        expect(exchangeCodeForSession).toHaveBeenCalledWith('abc');
        expect(to.origin).toBe('https://bryandebaun.dev');
        expect(`${to.pathname}${to.search}`).toBe('/media?tab=games');
    });

    it('keeps the password-reset hand-off working', async () => {
        const to = await land('code=abc&next=/reset-password');
        expect(to.pathname).toBe('/reset-password');
    });

    it.each([
        ['a protocol-relative URL', '%2F%2Fevil.example%2Fx'],
        ['a backslash host', '%2F%5Cevil.example'],
        ['an absolute URL', 'https%3A%2F%2Fevil.example%2F'],
    ])('stays on this site for %s (#196)', async (_label, next) => {
        const to = await land(`code=abc&next=${next}`);
        expect(to.origin).toBe('https://bryandebaun.dev');
        expect(to.pathname).toBe('/');
    });

    it('goes home without ?next=', async () => {
        const to = await land('code=abc');
        expect(to.pathname).toBe('/');
    });

    it('sends a failed exchange back to sign-in', async () => {
        exchangeCodeForSession.mockResolvedValue({ error: new Error('bad') });
        const to = await land('code=abc&next=/media');
        expect(`${to.pathname}${to.search}`).toBe('/login?error=callback');
    });
});
