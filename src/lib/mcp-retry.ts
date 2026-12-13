import type {
    AxiosError,
    AxiosInstance,
    InternalAxiosRequestConfig,
} from 'axios';
import { logger } from '@/lib/logger';

/** How long to wait before the one retry. */
export const RETRY_DELAY_MS = 750;

/** Gateway statuses Render answers while an instance restarts or redeploys. */
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

type RetriableConfig = InternalAxiosRequestConfig & { __mcpRetried?: boolean };

/**
 * Whether a failed request is worth one more try: a read (GET, so repeating
 * it changes nothing) whose connection dropped before any answer (`socket
 * hang up`, `ECONNRESET`) or that met a gateway error. An answer from the app
 * itself, a 404 or a 500 say, is final.
 */
export function isTransient(err: AxiosError): boolean {
    if (err.config?.method?.toLowerCase() !== 'get') return false;
    if (err.code === 'ERR_CANCELED') return false;
    const status = err.response?.status;
    return status === undefined || TRANSIENT_STATUSES.has(status);
}

/**
 * Retry a transient failure once, after a short pause (see
 * {@link isTransient}). The MCP server runs on Render's free tier, which drops
 * the odd connection; one retry turns that blip into a slower answer instead
 * of a failed page. One only: a server that is really down should fail fast.
 */
export function retryTransientReads(
    instance: AxiosInstance,
    delayMs: number = RETRY_DELAY_MS,
): AxiosInstance {
    instance.interceptors.response.use(undefined, async (err: AxiosError) => {
        const config = err.config as RetriableConfig | undefined;
        if (!config || config.__mcpRetried || !isTransient(err)) throw err;
        config.__mcpRetried = true;
        logger.warn('mcp: retrying a read once', {
            url: config.url,
            reason: err.response?.status ?? err.code ?? err.message,
        });
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return instance.request(config);
    });
    return instance;
}
