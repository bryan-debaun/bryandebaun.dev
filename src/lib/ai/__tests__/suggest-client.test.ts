import { afterEach, describe, expect, it, vi } from 'vitest';
import { SuggestionError, streamSuggestion } from '../suggest-client';

const request = {
    field: 'article-summary' as const,
    action: 'tighten' as const,
    text: 'Some text.',
};

/** A 200 NDJSON response delivered in the given byte chunks. */
function ndjson(chunks: string[]) {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            for (const c of chunks) controller.enqueue(encoder.encode(c));
            controller.close();
        },
    });
    return new Response(body, { status: 200 });
}

function mockFetch(res: Response) {
    const fetchMock = vi.fn().mockResolvedValue(res);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('streamSuggestion', () => {
    it('reassembles events split across chunks and resolves on done', async () => {
        const fetchMock = mockFetch(
            ndjson([
                '{"type":"text","te',
                'xt":"Hel"}\n{"type":"text","text":"lo"}\n',
                '{"type":"done","stopReason":"end_turn"}',
            ]),
        );
        const seen: string[] = [];
        const result = await streamSuggestion(request, (t) => seen.push(t));
        expect(seen).toEqual(['Hel', 'lo']);
        expect(result).toEqual({ stopReason: 'end_turn' });
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/ai/suggest',
            expect.objectContaining({ method: 'POST' }),
        );
    });

    it('rejects with the route error message on a non-200', async () => {
        mockFetch(
            Response.json(
                { error: 'The writing assistant is busy.' },
                { status: 429 },
            ),
        );
        await expect(streamSuggestion(request, () => {})).rejects.toEqual(
            new SuggestionError('The writing assistant is busy.'),
        );
    });

    it('rejects on a refusal, an error line, or a stream that just ends', async () => {
        mockFetch(ndjson(['{"type":"done","stopReason":"refusal"}\n']));
        await expect(streamSuggestion(request, () => {})).rejects.toThrow(
            /declined/,
        );

        mockFetch(
            ndjson([
                '{"type":"text","text":"Hal"}\n{"type":"error","message":"Broke."}\n',
            ]),
        );
        await expect(streamSuggestion(request, () => {})).rejects.toThrow(
            'Broke.',
        );

        mockFetch(ndjson(['{"type":"text","text":"Hal"}\n']));
        await expect(streamSuggestion(request, () => {})).rejects.toThrow(
            /stopped partway/,
        );
    });
});
