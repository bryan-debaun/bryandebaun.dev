import { ItemStatus } from '@/lib/types';

const LABELS: Record<string, string> = {
    [ItemStatus.NOT_STARTED]: 'Not started',
    [ItemStatus.IN_PROGRESS]: 'In progress',
    [ItemStatus.COMPLETED]: 'Completed',
};

/** A catalog status in words: "In progress", not "IN_PROGRESS". */
export function statusLabel(status?: string): string {
    if (!status) return 'Unknown';
    return LABELS[status] ?? status;
}

export default function StatusBadge({
    status,
}: {
    status?: ItemStatus | string | undefined;
}) {
    const classes =
        status === ItemStatus.COMPLETED
            ? 'bg-accent-subtle text-accent'
            : status === ItemStatus.IN_PROGRESS
              ? 'border border-accent/40 text-accent'
              : 'bg-surface-muted text-muted-foreground';

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${classes}`}
        >
            {status === ItemStatus.IN_PROGRESS ? (
                <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-accent shadow-[0_0_6px_var(--accent)]"
                />
            ) : null}
            {statusLabel(status)}
        </span>
    );
}
