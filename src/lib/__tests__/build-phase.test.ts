import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { isBuildPhase, withBuildFallback } from '../build-phase';
import { UpstreamError } from '../upstream-error';

const originalPhase = process.env.NEXT_PHASE;

afterEach(() => {
    if (originalPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = originalPhase;
    vi.restoreAllMocks();
});

const down = () =>
    Promise.reject(new UpstreamError('listPublishedArticles', { status: 503 }));

describe('withBuildFallback', () => {
    it('returns the loaded value when the upstream is up', async () => {
        await expect(
            withBuildFallback('test', async () => ['a'], []),
        ).resolves.toEqual(['a']);
    });

    it('rethrows an upstream failure at request/revalidation time', async () => {
        delete process.env.NEXT_PHASE;
        expect(isBuildPhase()).toBe(false);
        await expect(withBuildFallback('test', down, [])).rejects.toMatchObject(
            { name: 'UpstreamError', status: 503 },
        );
    });

    it('returns the fallback during next build so the build does not fail', async () => {
        process.env.NEXT_PHASE = PHASE_PRODUCTION_BUILD;
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(isBuildPhase()).toBe(true);
        await expect(withBuildFallback('test', down, [])).resolves.toEqual([]);
        expect(warn).toHaveBeenCalledOnce();
    });

    it('never swallows Next.js control-flow errors, even during build', async () => {
        process.env.NEXT_PHASE = PHASE_PRODUCTION_BUILD;
        // The shape Next uses for the dynamic-usage bailout during prerender.
        const dynamicUsage = Object.assign(new Error('Dynamic server usage'), {
            digest: 'DYNAMIC_SERVER_USAGE',
        });
        await expect(
            withBuildFallback('test', () => Promise.reject(dynamicUsage), []),
        ).rejects.toBe(dynamicUsage);
    });
});
