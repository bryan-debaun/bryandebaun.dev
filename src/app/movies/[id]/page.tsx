import { notFound } from 'next/navigation';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import { getMovie } from '@/lib/catalog/server';
import { parseId } from '@/lib/catalog/ids';
import { formatDate } from '@/lib/dates';

export default async function MoviePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const id = parseId((await params).id);
    // A missing movie is a 404; any other upstream failure renders ../error.tsx.
    const movie = id === null ? null : await getMovie(id);
    if (!movie) notFound();

    return (
        <CatalogDetail
            title={movie.title}
            backHref="/media"
            status={movie.status}
            description={movie.description}
            details={[
                { label: 'Released', value: formatDate(movie.releasedAt) },
                {
                    label: 'IMDb',
                    value: movie.imdbId ? (
                        <a
                            href={`https://www.imdb.com/title/${encodeURIComponent(movie.imdbId)}/`}
                            className="text-[var(--color-norwegian-700)] hover:underline dark:text-[var(--color-white)]"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {movie.imdbId}
                        </a>
                    ) : (
                        '—'
                    ),
                },
                { label: 'Updated', value: formatDate(movie.updatedAt) },
            ]}
            rated={movie}
        />
    );
}
