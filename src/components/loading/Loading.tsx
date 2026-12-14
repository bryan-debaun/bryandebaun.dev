import Skeleton from '@/components/Skeleton';
import LoadingCue from './LoadingCue';

/**
 * Route loading states (#200): placeholders shaped like the page that is
 * coming, so nothing jumps when it arrives. Server components; each route's
 * `loading.tsx` puts them together.
 */

/**
 * The loading region: the loading cue (a pill saying what is loading, with
 * the wolf) floating over placeholders shaped like the page. The placeholders
 * are hidden from assistive tech; the cue's line is the region's text.
 */
export function LoadingRegion({
    label,
    slow = 'Still loading. The server may be waking up.',
    children,
}: {
    /** What is loading: "Loading the media library". */
    label: string;
    /** Said instead after a few seconds; `null` keeps the label. */
    slow?: string | null;
    children: React.ReactNode;
}) {
    return (
        <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="relative"
        >
            <LoadingCue label={label} slow={slow} />
            <div aria-hidden="true">{children}</div>
        </div>
    );
}

/** A line of text, as a bar. */
export const Line = ({ className = 'h-4 w-full' }: { className?: string }) => (
    <Skeleton className={className} />
);

/** A tab bar of `count` tabs. */
export function TabsSkeleton({ count = 5 }: { count?: number }) {
    return (
        <div className="flex gap-6 border-b border-border pb-3">
            {Array.from({ length: count }, (_, i) => (
                <Skeleton key={i} className="h-4 w-16" />
            ))}
        </div>
    );
}

/**
 * A list table: the count and sort line, then the bordered table with a
 * header and `rows` rows, the first column a title with a line under it.
 */
export function TableSkeleton({
    rows = 8,
    columns = 4,
}: {
    rows?: number;
    columns?: number;
}) {
    const cells = Array.from({ length: columns - 1 }, (_, i) => i);
    return (
        <div>
            <div className="mb-3 flex items-center justify-between">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-44 rounded-md" />
            </div>
            <div className="card-glow overflow-hidden">
                <div className="flex gap-6 border-b border-border px-4 py-3">
                    <Skeleton className="h-3 w-24" />
                    {cells.map((i) => (
                        <Skeleton
                            key={i}
                            className="hidden h-3 w-16 sm:block"
                        />
                    ))}
                </div>
                <div className="divide-y divide-border">
                    {Array.from({ length: rows }, (_, r) => (
                        <div
                            key={r}
                            className="flex items-center gap-6 px-4 py-4"
                        >
                            <div className="flex-1 space-y-2">
                                {/* Varied widths, so it reads as titles. */}
                                <Skeleton
                                    className={`h-4 ${['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5'][r % 4]}`}
                                />
                                <Skeleton className="h-3 w-24" />
                            </div>
                            {cells.map((i) => (
                                <Skeleton
                                    key={i}
                                    className="hidden h-4 w-16 sm:block"
                                />
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** A catalog detail page: breadcrumb, title, status, then cover and text. */
export function DetailSkeleton() {
    return (
        <div className="p-6">
            <Skeleton className="mb-6 h-4 w-48" />
            <Skeleton className="mx-auto mb-4 h-7 w-64" />
            <Skeleton className="mx-auto mb-8 h-5 w-24 rounded-full" />
            <div className="flex flex-col gap-6 sm:flex-row">
                <Skeleton className="mx-auto h-48 w-32 shrink-0 sm:mx-0" />
                <div className="flex-1 space-y-3">
                    <Skeleton className="h-5 w-1/2" />
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-2/3" />
                </div>
            </div>
        </div>
    );
}

/** A grid of cards, as on the writing list. */
export function CardGridSkeleton({ count = 4 }: { count?: number }) {
    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: count }, (_, i) => (
                <div key={i} className="card-glow space-y-3 p-5">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <div className="flex gap-2 pt-2">
                        <Skeleton className="h-5 w-16 rounded-full" />
                        <Skeleton className="h-5 w-12 rounded-full" />
                    </div>
                </div>
            ))}
        </div>
    );
}

/** A form: labelled fields, then a large text area. */
export function FormSkeleton({ fields = 3 }: { fields?: number }) {
    return (
        <div className="max-w-3xl space-y-5">
            {Array.from({ length: fields }, (_, i) => (
                <div key={i} className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-10 w-full rounded-md" />
                </div>
            ))}
            <div className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-64 w-full rounded-md" />
            </div>
        </div>
    );
}

/** An article: title, date, then paragraphs. */
export function ArticleSkeleton() {
    return (
        <div className="mx-auto max-w-prose space-y-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-32" />
            {[0, 1, 2].map((p) => (
                <div key={p} className="space-y-2 pt-4">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-11/12" />
                    <Skeleton className="h-4 w-2/3" />
                </div>
            ))}
        </div>
    );
}
