import { NextResponse } from 'next/server';
import { listAuthors } from '@/lib/catalog/server';
import { upstreamErrorResponse } from '@/lib/api-error';

/** Public author list for client components; same body the MCP server sends. */
export async function GET() {
    try {
        return NextResponse.json(await listAuthors());
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to fetch from MCP');
    }
}
