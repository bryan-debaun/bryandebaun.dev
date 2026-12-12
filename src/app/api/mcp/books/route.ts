import { NextResponse } from 'next/server';
import { listBooks } from '@/lib/catalog/server';
import { upstreamErrorResponse } from '@/lib/api-error';

/** Public book list for client components; same body the MCP server sends. */
export async function GET() {
    try {
        return NextResponse.json(await listBooks());
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to fetch from MCP');
    }
}
