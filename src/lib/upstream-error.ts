/**
 * A failed read or write against the MCP server, raised by the data layer.
 *
 * The rule the website follows (and the MCP server already follows): an empty
 * result means "there are no rows", never "the upstream is down". So the
 * services throw this instead of returning `[]` or `null` on failure. Pages let
 * it reach their `error.tsx` boundary; route handlers turn it into a JSON error
 * response with {@link UpstreamError.status} (see `src/lib/api-error.ts`).
 */
export class UpstreamError extends Error {
    /** HTTP status to report: the upstream's error status if it sent one, else 502. */
    readonly status: number;
    /** The data-layer operation that failed, e.g. `listBooks`. */
    readonly operation: string;

    constructor(
        operation: string,
        options: { status?: number; reason?: string; cause?: unknown } = {},
    ) {
        const status = toErrorStatus(options.status);
        super(
            `${operation} failed: ${options.reason ?? `upstream responded ${status}`}`,
            { cause: options.cause },
        );
        this.name = 'UpstreamError';
        this.status = status;
        this.operation = operation;
    }
}

/** Keep a 4xx/5xx status as-is; anything else (missing, 2xx, garbage) becomes 502. */
function toErrorStatus(status: number | undefined): number {
    return typeof status === 'number' && status >= 400 && status <= 599
        ? status
        : 502;
}

/**
 * The HTTP status carried by an error: an {@link UpstreamError}'s status, or the
 * `response.status` of an Axios-style error from the generated MCP client.
 * `undefined` when the error carries none (network failure, timeout, bug).
 */
export function upstreamStatusOf(err: unknown): number | undefined {
    if (err instanceof UpstreamError) return err.status;
    if (typeof err === 'object' && err !== null) {
        const response = (err as { response?: { status?: unknown } }).response;
        if (typeof response?.status === 'number') return response.status;
    }
    return undefined;
}

/** The status a route handler should answer with for `err`: the upstream's 4xx/5xx, else 502. */
export function errorResponseStatus(err: unknown): number {
    return toErrorStatus(upstreamStatusOf(err));
}

/** True when the upstream said the record does not exist (HTTP 404). */
export function isUpstreamNotFound(err: unknown): boolean {
    return upstreamStatusOf(err) === 404;
}

/** Wrap any thrown value as an {@link UpstreamError}, keeping an existing one as-is. */
export function toUpstreamError(
    operation: string,
    err: unknown,
): UpstreamError {
    if (err instanceof UpstreamError) return err;
    return new UpstreamError(operation, {
        status: upstreamStatusOf(err),
        reason: err instanceof Error ? err.message : undefined,
        cause: err,
    });
}
