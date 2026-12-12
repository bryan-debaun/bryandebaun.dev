import { afterEach, describe, expect, it, vi } from 'vitest';
import { upstreamErrorResponse } from '../api-error';
import { logger } from '../logger';
import {
    errorResponseStatus,
    isUpstreamNotFound,
    toUpstreamError,
    UpstreamError,
} from '../upstream-error';

afterEach(() => {
    vi.restoreAllMocks();
});

const axiosLike = (status: number) =>
    Object.assign(new Error(`Request failed with status code ${status}`), {
        response: { status },
        config: { headers: { Authorization: 'Bearer super-secret-key' } },
    });

describe('UpstreamError', () => {
    it('keeps an upstream 4xx/5xx status and defaults everything else to 502', () => {
        expect(new UpstreamError('op', { status: 503 }).status).toBe(503);
        expect(new UpstreamError('op', { status: 404 }).status).toBe(404);
        expect(new UpstreamError('op').status).toBe(502);
        expect(new UpstreamError('op', { status: 200 }).status).toBe(502);
    });

    it('wraps Axios-style errors with their response status', () => {
        const err = toUpstreamError('listBooks', axiosLike(401));
        expect(err).toBeInstanceOf(UpstreamError);
        expect(err.status).toBe(401);
        expect(err.operation).toBe('listBooks');
        expect(toUpstreamError('other', err)).toBe(err);
    });

    it('recognises a 404 as not-found', () => {
        expect(isUpstreamNotFound(axiosLike(404))).toBe(true);
        expect(isUpstreamNotFound(axiosLike(500))).toBe(false);
        expect(isUpstreamNotFound(new Error('ECONNREFUSED'))).toBe(false);
    });

    it('maps errors to a response status', () => {
        expect(errorResponseStatus(axiosLike(503))).toBe(503);
        expect(errorResponseStatus(new Error('ECONNREFUSED'))).toBe(502);
    });
});

describe('upstreamErrorResponse', () => {
    it('answers with the upstream status and the shared { error } body', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = upstreamErrorResponse(
            axiosLike(503),
            'Failed to list bets',
        );
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ error: 'Failed to list bets' });
    });

    it('answers 502 when the upstream sent no status (network failure)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = upstreamErrorResponse(
            new Error('connect ECONNREFUSED'),
            'Failed to list bets',
        );
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: 'Failed to list bets' });
    });
});

describe('logger', () => {
    it('never prints an Axios error whole (its config carries the API key)', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        logger.error('boom', { error: axiosLike(500), path: '/api/x' });
        logger.error('boom', axiosLike(500));
        const printed = JSON.stringify(spy.mock.calls);
        expect(printed).not.toContain('super-secret-key');
        expect(spy.mock.calls[0][1]).toMatchObject({
            path: '/api/x',
            error: { name: 'Error', status: 500 },
        });
    });
});
