import 'server-only';
import type {
    Bet,
    BetAnalyticsResponse,
    CreateBetRequest,
    ListBetsResponse,
    SettleBetRequest,
    UpdateBetRequest,
} from '@bryandebaun/mcp-client';
import { adminApi, type McpApi } from '@/lib/admin-api';
import { unwrapApiResponse } from '@/lib/api-response';

/**
 * Server-side admin bets: the only code that calls the MCP Bet API (#163).
 * The `/api/admin/bets` routes call these after `requireAdmin()`; every call
 * acts as the signed-in admin. Errors propagate, and the routes map them with
 * `upstreamErrorResponse`.
 */

type Api = McpApi['api'];
export type ListBetsQuery = NonNullable<Parameters<Api['listBets']>[0]>;
export type AnalyticsQuery = NonNullable<Parameters<Api['getAnalytics']>[0]>;

export async function listBets(
    query: ListBetsQuery,
): Promise<ListBetsResponse> {
    const api = await adminApi();
    return unwrapApiResponse<ListBetsResponse>(await api.api.listBets(query));
}

export async function getAnalytics(
    query: AnalyticsQuery,
): Promise<BetAnalyticsResponse> {
    const api = await adminApi();
    return unwrapApiResponse<BetAnalyticsResponse>(
        await api.api.getAnalytics(query),
    );
}

export async function createBet(body: CreateBetRequest): Promise<Bet> {
    const api = await adminApi();
    return unwrapApiResponse<Bet>(await api.api.createBet(body));
}

export async function updateBet(
    id: number,
    body: UpdateBetRequest,
): Promise<Bet> {
    const api = await adminApi();
    return unwrapApiResponse<Bet>(await api.api.updateBet(id, body));
}

export async function settleBet(
    id: number,
    body: SettleBetRequest,
): Promise<Bet> {
    const api = await adminApi();
    return unwrapApiResponse<Bet>(await api.api.settleBet(id, body));
}

export async function deleteBet(id: number): Promise<void> {
    const api = await adminApi();
    await api.api.deleteBet(id);
}
