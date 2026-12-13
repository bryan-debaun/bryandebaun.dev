import { NextResponse, type NextRequest } from 'next/server';
import {
    BetMarket,
    BetSource,
    BetStatus,
    type CreateBetRequest,
} from '@bryandebaun/mcp-client';
import { readJsonObject } from '@/lib/admin-api';
import { upstreamErrorResponse } from '@/lib/api-error';
import { requireAdmin } from '@/lib/auth-guard';
import { asEnum } from '@/lib/bets';
import { createBet, listBets } from '@/lib/services/admin-bets';

/** A query number, or `undefined` when absent or not a non-negative integer. */
function asCount(value: string | null): number | undefined {
    const n = Number(value);
    return value && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/**
 * GET /api/admin/bets
 *
 * Lists bets, forwarding the filters `listBets` supports (source, status,
 * sport, market, limit, offset). Unknown enum values are dropped.
 */
export async function GET(req: NextRequest) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const sp = new URL(req.url).searchParams;
    try {
        const payload = await listBets({
            source: asEnum(BetSource, sp.get('source')),
            status: asEnum(BetStatus, sp.get('status')),
            sport: sp.get('sport') ?? undefined,
            market: asEnum(BetMarket, sp.get('market')),
            limit: asCount(sp.get('limit')),
            offset: asCount(sp.get('offset')),
        });
        return NextResponse.json(payload);
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to list bets');
    }
}

/**
 * POST /api/admin/bets — log a new bet. The body is a {@link CreateBetRequest};
 * the MCP server validates it.
 */
export async function POST(req: NextRequest) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const body = await readJsonObject<CreateBetRequest>(req);
    if (!body) {
        return NextResponse.json(
            { error: 'Expected a JSON object' },
            { status: 400 },
        );
    }
    try {
        const created = await createBet(body);
        return NextResponse.json(created, { status: 201 });
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to create bet');
    }
}
