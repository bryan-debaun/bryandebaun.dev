import { NextResponse } from 'next/server';
import type { ListAuthorsResponse } from '@bryandebaun/mcp-client';
import { proxyCall } from '@/lib/mcp-proxy';

import { createApi as _createApi } from '@/lib/mcp';
import { upstreamErrorResponse } from '@/lib/api-error';
export function createApi() {
    return _createApi();
}

export async function GET() {
    // Import the module namespace dynamically so tests can spy on the exported `createApi` function.
    const mod = await import('./route');
    const api = mod.createApi();

    try {
        const result = await proxyCall<ListAuthorsResponse>(
            (a) => a.api.listAuthors(),
            api,
        );
        return NextResponse.json(result.body, { status: result.status });
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to fetch authors');
    }
}
