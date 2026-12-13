import axios, { AxiosError, type AxiosAdapter } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { retryTransientReads } from '@/lib/mcp-retry';

afterEach(() => {
    vi.restoreAllMocks();
});

/** An Axios instance whose transport answers from `outcomes`, in order. */
function client(outcomes: Array<number | 'drop'>) {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const calls: string[] = [];
    const adapter: AxiosAdapter = async (config) => {
        calls.push(config.method ?? '');
        const next = outcomes.shift() ?? 200;
        if (next === 'drop') {
            throw new AxiosError('socket hang up', 'ECONNRESET', config, {});
        }
        const response = {
            data: { ok: next },
            status: next,
            statusText: '',
            headers: {},
            config,
        };
        if (next >= 400) {
            throw new AxiosError(
                `status ${next}`,
                'ERR_BAD_RESPONSE',
                config,
                {},
                response,
            );
        }
        return response;
    };
    const instance = retryTransientReads(
        axios.create({ adapter, baseURL: 'http://mcp.test' }),
        0,
    );
    return { instance, calls };
}

describe('retryTransientReads', () => {
    it.each([
        ['a dropped connection', 'drop'],
        ['a 502', 502],
        ['a 503', 503],
        ['a 504', 504],
    ] as const)('retries a read once after %s', async (_why, first) => {
        const { instance, calls } = client([first, 200]);
        const res = await instance.get('/api/books');
        expect(res.status).toBe(200);
        expect(calls).toHaveLength(2);
    });

    it('gives up after one retry', async () => {
        const { instance, calls } = client(['drop', 'drop', 200]);
        await expect(instance.get('/api/books')).rejects.toMatchObject({
            code: 'ECONNRESET',
        });
        expect(calls).toHaveLength(2);
    });

    it.each([404, 500, 401])('does not retry a %i', async (status) => {
        const { instance, calls } = client([status, 200]);
        await expect(instance.get('/api/books')).rejects.toMatchObject({
            response: { status },
        });
        expect(calls).toHaveLength(1);
    });

    it('never repeats a write', async () => {
        const { instance, calls } = client(['drop', 200]);
        await expect(instance.post('/api/admin/bets', {})).rejects.toThrow();
        expect(calls).toEqual(['post']);
    });
});
