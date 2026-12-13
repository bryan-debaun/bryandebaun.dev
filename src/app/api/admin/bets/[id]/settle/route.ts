import { NextResponse, type NextRequest } from 'next/server';
import type { SettleBetRequest } from '@bryandebaun/mcp-client';
import { readJsonObject } from '@/lib/admin-api';
import { upstreamErrorResponse } from '@/lib/api-error';
import { requireAdmin } from '@/lib/auth-guard';
import { parseId } from '@/lib/catalog/ids';
import { settleBet } from '@/lib/services/admin-bets';

type RouteContext = {
    params: { id: string } | Promise<{ id: string }>;
};

/**
 * POST /api/admin/bets/[id]/settle — settle a bet outcome
 * (WON | LOST | PUSH | VOID). Payout is computed upstream on a win.
 */
export async function POST(req: NextRequest, context: RouteContext) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const id = parseId((await context.params).id);
    if (id === null) {
        return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    }
    const body = await readJsonObject<SettleBetRequest>(req);
    if (!body) {
        return NextResponse.json(
            { error: 'Expected a JSON object' },
            { status: 400 },
        );
    }

    try {
        return NextResponse.json(await settleBet(id, body));
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to settle bet');
    }
}
