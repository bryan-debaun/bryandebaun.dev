/**
 * Read a fetch response's NDJSON body line by line (browser side of the admin
 * AI streams). Blank lines are skipped; a final line without a newline is
 * still delivered.
 */
export async function* ndjsonLines(
    body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        if (done && buffer) lines.push(buffer);
        for (const line of lines) {
            if (line.trim()) yield line;
        }
        if (done) return;
    }
}

/** The `{ error }` message of a failed request, or a status line. */
export async function errorMessageOf(res: Response): Promise<string> {
    try {
        const data: { error?: unknown } = await res.json();
        if (typeof data.error === 'string') return data.error;
    } catch {
        /* keep the status message */
    }
    return `The assistant answered ${res.status}.`;
}
