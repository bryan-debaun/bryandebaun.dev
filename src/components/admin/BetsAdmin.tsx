'use client';

import { useMemo, useState } from 'react';
import type { CellContext, ColumnDef } from '@tanstack/react-table';
import {
    type Bet,
    type CreateBetRequest,
    type SettleBetRequest,
    BetSource,
    BetStatus,
} from '@bryandebaun/mcp-client';
import Table from '@/components/Table';
import Select from '@/components/Select';
import BetAssistant from '@/components/admin/BetAssistant';
import BetForm from '@/components/admin/BetForm';
import type { BetDraft } from '@/lib/ai/bet-proposal';
import BetAnalyticsPanel from '@/components/admin/BetAnalyticsPanel';
import { useAdminBets } from '@/lib/hooks/useAdminBets';
import {
    type BetFilters,
    MARKET_OPTIONS,
    SPORT_OPTIONS,
    clvPercent,
    formatAmericanOdds,
    formatBetDate,
    formatClvPercent,
    formatCurrency,
    marketLabel,
    potentialReturn,
} from '@/lib/bets';

const SETTLE_OPTIONS: SettleBetRequest['status'][] = [
    'WON',
    'LOST',
    'PUSH',
    'VOID',
];

function StatusPill({ status }: { status: BetStatus }) {
    const tone: Record<BetStatus, string> = {
        [BetStatus.PENDING]: 'bg-surface-muted text-muted-foreground',
        [BetStatus.WON]: 'bg-green-100 text-green-800',
        [BetStatus.LOST]: 'bg-red-100 text-red-800',
        [BetStatus.PUSH]: 'bg-amber-100 text-amber-800',
        [BetStatus.VOID]: 'bg-gray-100 text-gray-700',
    };
    return (
        <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${tone[status]}`}
        >
            {status}
        </span>
    );
}

function SourcePill({ source }: { source: BetSource }) {
    const isAi = source === BetSource.AI_ASSISTED;
    return (
        <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                isAi
                    ? 'bg-accent-subtle text-accent'
                    : 'bg-chart-2/15 text-chart-2'
            }`}
        >
            {isAi ? 'AI' : 'Intuition'}
        </span>
    );
}

/** AI metadata cell: model + EV with an expandable rationale. */
function AiMetaCell({ bet }: { bet: Bet }) {
    if (bet.source !== BetSource.AI_ASSISTED) {
        return <span className="text-muted-foreground">–</span>;
    }
    const evText =
        bet.aiEV != null ? `EV ${bet.aiEV > 0 ? '+' : ''}${bet.aiEV}` : null;
    return (
        <div className="flex flex-col gap-0.5 text-xs">
            <span className="font-medium">{bet.aiModel ?? 'model ?'}</span>
            {evText ? (
                <span className="text-muted-foreground">{evText}</span>
            ) : null}
            {bet.aiRationale ? (
                <details className="max-w-[16rem]">
                    <summary className="cursor-pointer text-accent">
                        Rationale
                    </summary>
                    <p className="mt-1 whitespace-normal text-muted-foreground">
                        {bet.aiRationale}
                    </p>
                </details>
            ) : null}
        </div>
    );
}

type Props = {
    /** Server-fetched initial bets (optional; the hook also fetches). */
    initialBets?: Bet[];
};

export default function BetsAdmin(_props: Props) {
    const [filters, setFilters] = useState<BetFilters>({});
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Bet | null>(null);
    /** A bet assistant proposal being reviewed in the form (#104). */
    const [draft, setDraft] = useState<BetDraft | null>(null);
    const [assistantOpen, setAssistantOpen] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const {
        bets,
        betsLoading,
        betsError,
        analytics,
        analyticsLoading,
        analyticsError,
        createMutation,
        updateMutation,
        settleMutation,
        deleteMutation,
    } = useAdminBets(filters);

    const setFilter = (key: keyof BetFilters, value: string) => {
        setFilters((prev) => ({
            ...prev,
            [key]: value === '' ? undefined : value,
        }));
    };

    const handleCreate = async (data: CreateBetRequest) => {
        setActionError(null);
        if (editing) {
            await updateMutation.mutateAsync({ id: editing.id, body: data });
        } else {
            await createMutation.mutateAsync(data);
        }
        // A saved proposal is done with: close the assistant too.
        if (draft) setAssistantOpen(false);
        setFormOpen(false);
        setEditing(null);
        setDraft(null);
    };

    const handleSettle = (bet: Bet, status: SettleBetRequest['status']) => {
        setActionError(null);
        const payoutInput =
            status === 'WON'
                ? window.prompt(
                      'Payout for this win (leave blank to auto-compute):',
                      '',
                  )
                : null;
        const body: SettleBetRequest = { status };
        if (payoutInput && payoutInput.trim() !== '') {
            const payout = Number(payoutInput);
            if (!Number.isNaN(payout)) body.payout = payout;
        }
        settleMutation.mutate(
            { id: bet.id, body },
            { onError: (e) => setActionError((e as Error).message) },
        );
    };

    const handleDelete = (bet: Bet) => {
        if (
            !window.confirm(
                `Delete the bet "${bet.selection}" on ${bet.event}? This cannot be undone.`,
            )
        ) {
            return;
        }
        setActionError(null);
        deleteMutation.mutate(bet.id, {
            onError: (e) => setActionError((e as Error).message),
        });
    };

    const columns = useMemo<ColumnDef<Bet, unknown>[]>(
        () => [
            {
                id: 'placedAt',
                header: 'Placed',
                cell: (info: CellContext<Bet, unknown>) =>
                    formatBetDate(info.row.original.placedAt),
            },
            {
                id: 'sport',
                header: 'Sport',
                cell: (info: CellContext<Bet, unknown>) =>
                    info.row.original.sport,
            },
            {
                id: 'event',
                header: 'Event',
                meta: {
                    headerClassName: 'text-left',
                    cellClassName: 'text-left',
                },
                cell: (info: CellContext<Bet, unknown>) => {
                    const v = info.row.original.event;
                    return (
                        <span
                            className="block max-w-[12rem] truncate"
                            title={v}
                        >
                            {v}
                        </span>
                    );
                },
            },
            {
                id: 'market',
                header: 'Market',
                cell: (info: CellContext<Bet, unknown>) =>
                    marketLabel(info.row.original.market),
            },
            {
                id: 'selection',
                header: 'Selection',
                meta: {
                    headerClassName: 'text-left',
                    cellClassName: 'text-left',
                },
                cell: (info: CellContext<Bet, unknown>) => {
                    const b = info.row.original;
                    const v =
                        b.line != null
                            ? `${b.selection} (${b.line > 0 ? '+' : ''}${b.line})`
                            : b.selection;
                    return (
                        <span
                            className="block max-w-[18rem] truncate"
                            title={v}
                        >
                            {v}
                        </span>
                    );
                },
            },
            {
                id: 'oddsAmerican',
                header: 'Odds',
                cell: (info: CellContext<Bet, unknown>) =>
                    formatAmericanOdds(info.row.original.oddsAmerican),
            },
            {
                id: 'stake',
                header: 'Stake',
                cell: (info: CellContext<Bet, unknown>) =>
                    formatCurrency(info.row.original.stake),
            },
            {
                id: 'status',
                header: 'Status',
                cell: (info: CellContext<Bet, unknown>) => (
                    <StatusPill status={info.row.original.status} />
                ),
            },
            {
                id: 'source',
                header: 'Source',
                cell: (info: CellContext<Bet, unknown>) => (
                    <SourcePill source={info.row.original.source} />
                ),
            },
            {
                id: 'payout',
                header: 'Payout',
                cell: (info: CellContext<Bet, unknown>) => {
                    const bet = info.row.original;
                    // Settled bets show the actual payout; pending bets show the
                    // estimated return (derived from stake + odds), marked with ~.
                    if (bet.payout != null) return formatCurrency(bet.payout);
                    const est = potentialReturn(bet.stake, bet.oddsAmerican);
                    return est != null ? (
                        <span
                            className="italic text-muted-foreground"
                            title="Estimated payout if this bet wins"
                        >
                            ~{formatCurrency(est)}
                        </span>
                    ) : (
                        '–'
                    );
                },
            },
            {
                id: 'clv',
                header: 'CLV',
                cell: (info: CellContext<Bet, unknown>) =>
                    formatClvPercent(clvPercent(info.row.original)),
            },
            {
                id: 'ai',
                header: 'AI',
                meta: {
                    headerClassName: 'text-left',
                    cellClassName: 'text-left',
                },
                cell: (info: CellContext<Bet, unknown>) => (
                    <AiMetaCell bet={info.row.original} />
                ),
            },
            {
                id: 'actions',
                header: 'Actions',
                meta: {
                    headerClassName: 'text-right',
                    cellClassName: 'text-right',
                },
                cell: (info: CellContext<Bet, unknown>) => {
                    const bet = info.row.original;
                    const pending = bet.status === BetStatus.PENDING;
                    return (
                        <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    className="rounded px-2 py-0.5 text-xs underline cursor-pointer"
                                    onClick={() => {
                                        setEditing(bet);
                                        setFormOpen(true);
                                    }}
                                >
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    className="rounded px-2 py-0.5 text-xs text-red-600 underline cursor-pointer"
                                    onClick={() => handleDelete(bet)}
                                    disabled={deleteMutation.isPending}
                                >
                                    Delete
                                </button>
                            </div>
                            {pending ? (
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                    {SETTLE_OPTIONS.map((s) => (
                                        <button
                                            key={s}
                                            type="button"
                                            className="rounded border border-border px-1.5 py-0.5 text-[10px] cursor-pointer hover:bg-accent-subtle"
                                            onClick={() => handleSettle(bet, s)}
                                            disabled={settleMutation.isPending}
                                        >
                                            {s}
                                        </button>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    );
                },
            },
        ],
        // Mutations are stable; pending flags drive disabled state.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [deleteMutation.isPending, settleMutation.isPending],
    );

    return (
        <div>
            {/* Filters drive both analytics and the log. */}
            <div className="mb-6 flex flex-wrap items-end gap-3">
                <div className="flex flex-col w-44">
                    <label htmlFor="filter-source" className="text-sm mb-1">
                        Source
                    </label>
                    <Select
                        id="filter-source"
                        ariaLabel="Source"
                        value={filters.source ?? ''}
                        onValueChange={(v) => setFilter('source', v)}
                        options={[
                            { value: '', label: 'All' },
                            { value: BetSource.INTUITION, label: 'Intuition' },
                            {
                                value: BetSource.AI_ASSISTED,
                                label: 'AI-assisted',
                            },
                        ]}
                    />
                </div>
                <div className="flex flex-col w-44">
                    <label htmlFor="filter-status" className="text-sm mb-1">
                        Status
                    </label>
                    <Select
                        id="filter-status"
                        ariaLabel="Status"
                        value={filters.status ?? ''}
                        onValueChange={(v) => setFilter('status', v)}
                        options={[
                            { value: '', label: 'All' },
                            ...Object.values(BetStatus).map((s) => ({
                                value: s,
                                label: s,
                            })),
                        ]}
                    />
                </div>
                <div className="flex flex-col w-44">
                    <label htmlFor="filter-market" className="text-sm mb-1">
                        Market
                    </label>
                    <Select
                        id="filter-market"
                        ariaLabel="Market"
                        value={filters.market ?? ''}
                        onValueChange={(v) => setFilter('market', v)}
                        options={[
                            { value: '', label: 'All' },
                            ...MARKET_OPTIONS,
                        ]}
                    />
                </div>
                <div className="flex flex-col w-44">
                    <label htmlFor="filter-sport" className="text-sm mb-1">
                        Sport
                    </label>
                    <Select
                        id="filter-sport"
                        ariaLabel="Sport"
                        value={filters.sport ?? ''}
                        onValueChange={(v) => setFilter('sport', v)}
                        options={[
                            { value: '', label: 'All' },
                            ...SPORT_OPTIONS,
                        ]}
                    />
                </div>
                <div className="flex flex-col w-44">
                    <label htmlFor="filter-from" className="text-sm mb-1">
                        From
                    </label>
                    <input
                        id="filter-from"
                        type="date"
                        className="form-input w-full"
                        value={filters.from ?? ''}
                        onChange={(e) => setFilter('from', e.target.value)}
                    />
                </div>
                <div className="flex flex-col w-44">
                    <label htmlFor="filter-to" className="text-sm mb-1">
                        To
                    </label>
                    <input
                        id="filter-to"
                        type="date"
                        className="form-input w-full"
                        value={filters.to ?? ''}
                        onChange={(e) => setFilter('to', e.target.value)}
                    />
                </div>
                <div className="ml-auto flex items-end gap-2">
                    <button
                        type="button"
                        className="btn btn--outline"
                        aria-expanded={assistantOpen}
                        onClick={() => setAssistantOpen((open) => !open)}
                    >
                        Ask the assistant
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                            setEditing(null);
                            setDraft(null);
                            setFormOpen(true);
                        }}
                    >
                        Log bet
                    </button>
                </div>
            </div>

            {actionError ? (
                <p role="alert" className="mb-4 text-sm text-red-600">
                    {actionError}
                </p>
            ) : null}

            {assistantOpen ? (
                <BetAssistant
                    onUseDraft={(d) => {
                        setEditing(null);
                        setDraft(d);
                        setFormOpen(true);
                    }}
                    onClose={() => setAssistantOpen(false)}
                />
            ) : null}

            {/* Intuition-vs-AI analytics leads the page. */}
            <BetAnalyticsPanel
                analytics={analytics}
                isLoading={analyticsLoading}
                error={analyticsError}
            />

            <h3 className="text-lg font-semibold mb-3">Bet log</h3>
            {betsError ? (
                <p role="alert" className="mb-4 text-sm text-red-600">
                    {betsError.message || 'Failed to load bets.'}
                </p>
            ) : null}
            {betsLoading ? (
                <p className="mb-4 text-sm text-muted-foreground">
                    Loading bets…
                </p>
            ) : null}

            <Table data={bets} columns={columns} caption="Admin bet log" />

            {formOpen ? (
                <BetForm
                    mode={editing ? 'edit' : 'create'}
                    initialValues={editing ?? draft ?? undefined}
                    onSubmit={handleCreate}
                    onCancel={() => {
                        setFormOpen(false);
                        setEditing(null);
                        setDraft(null);
                    }}
                />
            ) : null}
        </div>
    );
}
