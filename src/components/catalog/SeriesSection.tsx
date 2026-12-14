import Link from 'next/link';
import type { Series } from '@bryandebaun/mcp-client';
import { Rating } from './columns';

type Entry = { id: number; seriesPosition?: number | null };

/**
 * An entry's place in its series (#195): "Book 3 of Dungeon Crawler Carl", the
 * series' own rating, and every entry in order, the others as links.
 */
export default function SeriesSection<T extends Entry>({
    current,
    series,
    entries,
    noun,
    href,
    label,
}: {
    current: T;
    series: Series;
    entries: T[];
    /** Singular, capitalised: "Book". */
    noun: string;
    href: (item: T) => string;
    label: (item: T) => string;
}) {
    const place = current.seriesPosition
        ? `${noun} ${current.seriesPosition} of`
        : 'Part of';
    return (
        <section className="mb-6" aria-labelledby="series-heading">
            <h2 id="series-heading" className="text-lg font-medium">
                Series
            </h2>
            <div className="mt-2 rounded border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                        {place}{' '}
                        <strong className="font-semibold">
                            {series.title}
                        </strong>
                    </p>
                    {typeof series.rating === 'number' ? (
                        <Rating value={series.rating} />
                    ) : null}
                </div>
                {series.review ? (
                    <p className="mt-2 text-muted-foreground">
                        {series.review}
                    </p>
                ) : null}
                <ol className="mt-3 space-y-1">
                    {entries.map((e) => (
                        <li key={e.id} className="flex items-baseline gap-2">
                            <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                                {e.seriesPosition ?? '·'}
                            </span>
                            {e.id === current.id ? (
                                <span
                                    aria-current="page"
                                    className="font-medium"
                                >
                                    {label(e)}
                                </span>
                            ) : (
                                <Link
                                    href={href(e)}
                                    className="underline-offset-4 hover:text-accent hover:underline"
                                >
                                    {label(e)}
                                </Link>
                            )}
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
