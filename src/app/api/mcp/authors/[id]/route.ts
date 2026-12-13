import { NextResponse, type NextRequest } from 'next/server';
import { getAuthor } from '@/lib/catalog/server';
import { upstreamErrorResponse } from '@/lib/api-error';

/** Public single-author read for client components. */
export async function GET(
    _req: NextRequest,
    context: { params: { id: string } | Promise<{ id: string }> },
) {
    const { id } = await context.params;
    try {
        const item = await getAuthor(Number(id));
        if (!item) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 });
        }
        return NextResponse.json(item);
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to fetch from MCP');
    }
}
