/**
 * The single logging and error-reporting seam for `src/lib`.
 *
 * Everything in the data layer logs through here instead of calling `console.*`
 * directly. Today every level writes to the console, which Vercel captures as
 * runtime logs; the repo has no Sentry or OpenTelemetry exporter configured.
 * Adding one means changing `emit()` (for example, forwarding `error` entries to
 * the reporter's `captureException`) with no changes at the call sites.
 *
 * Isomorphic on purpose: client components such as the `error.tsx` boundaries
 * report through it too.
 *
 * Errors passed in `details` (directly, or as a top-level value of a details
 * object) are reduced to name/message/status/code. A raw Axios error carries
 * the request config, including the `Authorization` header, so it must never
 * be printed whole.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type ErrorSummary = {
    name: string;
    message: string;
    status?: number;
    code?: string;
    digest?: string;
    cause?: ErrorSummary | string;
};

function summarizeError(err: Error, depth = 0): ErrorSummary {
    const e = err as Error & {
        status?: unknown;
        code?: unknown;
        digest?: unknown;
        response?: { status?: unknown };
    };
    const status =
        typeof e.status === 'number'
            ? e.status
            : typeof e.response?.status === 'number'
              ? e.response.status
              : undefined;
    const summary: ErrorSummary = { name: e.name, message: e.message };
    if (status !== undefined) summary.status = status;
    if (typeof e.code === 'string') summary.code = e.code;
    if (typeof e.digest === 'string') summary.digest = e.digest;
    if (e.cause !== undefined && depth < 2) {
        summary.cause =
            e.cause instanceof Error
                ? summarizeError(e.cause, depth + 1)
                : String(e.cause);
    }
    return summary;
}

function sanitize(details: unknown): unknown {
    if (details instanceof Error) return summarizeError(details);
    if (
        typeof details === 'object' &&
        details !== null &&
        Object.getPrototypeOf(details) === Object.prototype
    ) {
        const out: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(details)) {
            out[key] = value instanceof Error ? summarizeError(value) : value;
        }
        return out;
    }
    return details;
}

function emit(level: LogLevel, message: string, details?: unknown): void {
    // Look the console method up at call time so tests can spy on it.
    if (details === undefined) {
        console[level](message);
    } else {
        console[level](message, sanitize(details));
    }
}

export const logger = {
    debug: (message: string, details?: unknown) =>
        emit('debug', message, details),
    info: (message: string, details?: unknown) =>
        emit('info', message, details),
    warn: (message: string, details?: unknown) =>
        emit('warn', message, details),
    error: (message: string, details?: unknown) =>
        emit('error', message, details),
};
