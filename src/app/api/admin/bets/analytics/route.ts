import { NextResponse, type NextRequest } from 'next/server';
import { BetMarket, BetSource } from '@bryandebaun/mcp-client';
import { upstreamErrorResponse } from '@/lib/api-error';
import { requireAdmin } from '@/lib/auth-guard';
import { asEnum } from '@/lib/bets';
import { getAnalytics } from '@/lib/services/admin-bets';

/**
 * GET /api/admin/bets/analytics
 *
 * The intuition-vs-AI scoreboard, forwarding the filters `getAnalytics`
 * supports (source, sport, market, from, to; no `status`).
 */
export async function GET(req: NextRequest) {
    const guard = await requireAdmin();
    if (guard) return guard;

    const sp = new URL(req.url).searchParams;
    try {
        const payload = await getAnalytics({
            source: asEnum(BetSource, sp.get('source')),
            sport: sp.get('sport') ?? undefined,
            market: asEnum(BetMarket, sp.get('market')),
            from: sp.get('from') ?? undefined,
            to: sp.get('to') ?? undefined,
        });
        return NextResponse.json(payload);
    } catch (e) {
        return upstreamErrorResponse(e, 'Failed to load bet analytics');
    }
}
