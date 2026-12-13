import { NextResponse, type NextRequest } from 'next/server';
import type { UpdateBetRequest } from '@bryandebaun/mcp-client';
import { readJsonObject } from '@/lib/admin-api';
import { upstreamErrorResponse } from '@/lib/api-error';
import { requireAdmin } from '@/lib/auth-guard';
import { parseId } from '@/lib/catalog/ids';
import { deleteBet, updateBet } from '@/lib/services/admin-bets';

type RouteContext = {
    params: { id: string } | Promise<{ id: string }>;
};

const badRequest = (error: string) =>
    NextResponse.json({ error }, { status: 400 });

/**
 * PUT /api/admin/bets/[id] — edit a bet (details, or the closing line for CLV).
 */
export async function PUT(req: NextRequest, context: RouteContext) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const id = parseId((await context.params).id);
    if (id === null) return badRequest('Invalid id');
    const body = await readJsonObject<UpdateBetRequest>(req);
    if (!body) return badRequest('Expected a JSON object');

    try {
        return NextResponse.json(await updateBet(id, body));
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to update bet');
    }
}

/**
 * DELETE /api/admin/bets/[id] — remove a bet.
 */
export async function DELETE(_req: NextRequest, context: RouteContext) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const id = parseId((await context.params).id);
    if (id === null) return badRequest('Invalid id');

    try {
        await deleteBet(id);
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to delete bet');
    }
}
