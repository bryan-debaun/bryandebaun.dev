import { afterEach, describe, expect, it, vi } from 'vitest';
import { slowDownInDevelopment } from '../mcp';

/** A stand-in Axios instance that keeps the request interceptor it is given. */
function instance() {
    const added: (<C>(config: C) => Promise<C>)[] = [];
    return {
        added,
        interceptors: {
            request: { use: (f: <C>(c: C) => Promise<C>) => added.push(f) },
        },
    };
}

afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
});

describe('slowDownInDevelopment', () => {
    it('delays each request by MCP_DEV_DELAY_MS outside production', async () => {
        vi.stubEnv('NODE_ENV', 'development');
        vi.stubEnv('MCP_DEV_DELAY_MS', '3000');
        vi.useFakeTimers();
        const api = instance();
        slowDownInDevelopment(api);
        expect(api.added).toHaveLength(1);
        let done = false;
        const sent = api.added[0]({ url: '/x' }).then((c) => {
            done = true;
            return c;
        });
        await vi.advanceTimersByTimeAsync(2999);
        expect(done).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(await sent).toEqual({ url: '/x' });
    });

    it('never delays a production build', () => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('MCP_DEV_DELAY_MS', '3000');
        const api = instance();
        slowDownInDevelopment(api);
        expect(api.added).toHaveLength(0);
    });

    it('does nothing when unset or not a positive number', () => {
        vi.stubEnv('NODE_ENV', 'development');
        for (const value of ['', '0', '-5', 'soon']) {
            vi.stubEnv('MCP_DEV_DELAY_MS', value);
            const api = instance();
            slowDownInDevelopment(api);
            expect(api.added).toHaveLength(0);
        }
    });
});
