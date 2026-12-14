import type { ReactNode } from 'react';
import Breadcrumbs, { type Crumb } from '@/components/Breadcrumbs';
import Stars from '@/components/Stars';
import StatusBadge from '@/components/StatusBadge';
import { formatDate } from '@/lib/dates';

/**
 * The detail page layout the catalog kinds share (#170): heading, status,
 * description, a details grid and the personal rating. Books keep their own
 * page for the OpenLibrary enrichment but use {@link RatingSection}.
 */

export type Rated = {
    rating?: number | null;
    ratedAt?: string | null;
    review?: string | null;
};

export function RatingSection({ item }: { item: Rated }) {
    return (
        <section>
            <h2 className="text-lg font-medium">My Rating</h2>
            <div className="mt-2 text-center">
                {typeof item.rating === 'number' ? (
                    <div className="p-3 rounded border border-border text-center">
                        <div className="flex flex-col sm:flex-row items-center sm:justify-center sm:gap-3">
                            <div className="flex items-center gap-3">
                                <Stars value={item.rating} />
                                <div className="text-sm">
                                    {item.rating} / 10
                                </div>
                            </div>
                            {item.ratedAt && (
                                <div className="text-xs text-muted-foreground mt-2 sm:mt-0">
                                    {formatDate(item.ratedAt)}
                                </div>
                            )}
                        </div>
                        {item.review ? (
                            <div className="mt-2 text-sm text-center">
                                {item.review}
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <div className="text-sm text-muted-foreground">
                        No rating yet
                    </div>
                )}
            </div>
        </section>
    );
}

type Props = {
    title: string;
    /** The way back up, e.g. {@link mediaTrail}. */
    trail: Crumb[];
    status?: string;
    description?: string;
    details: { label: string; value: ReactNode }[];
    /** Omit for kinds that are not rated (creators). */
    rated?: Rated;
    /** The entry's series, when it has one (#195). */
    series?: ReactNode;
};

export default function CatalogDetail({
    title,
    trail,
    status,
    description,
    details,
    rated,
    series,
}: Props) {
    return (
        <main className="p-6">
            <Breadcrumbs trail={trail} current={title} />
            <h1 className="mb-4 text-center text-2xl font-semibold">{title}</h1>

            {status ? (
                <div className="mb-4 flex items-center justify-center gap-3">
                    <StatusBadge status={status} />
                </div>
            ) : null}

            <section className="mb-6">
                <h2 className="text-lg font-medium">Description</h2>
                <p className="mt-2 text-sm text-muted-foreground text-center">
                    {description || 'No description'}
                </p>
            </section>

            {series}

            <section className="mb-6">
                <h2 className="text-lg font-medium">Details</h2>
                <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-center">
                    {details.map((d) => (
                        <div key={d.label}>
                            <dt className="text-xs text-muted-foreground">
                                {d.label}
                            </dt>
                            <dd className="mt-1">{d.value}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            {rated ? <RatingSection item={rated} /> : null}
        </main>
    );
}
