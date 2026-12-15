import { notFound } from 'next/navigation';
import { mediaTrail } from '@/components/Breadcrumbs';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import SeriesSection from '@/components/catalog/SeriesSection';
import {
    getVideoGame,
    listVideoGames,
    seriesContext,
} from '@/lib/catalog/server';
import { parseId } from '@/lib/catalog/ids';
import { formatDate } from '@/lib/dates';

export default async function GamePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const id = parseId((await params).id);
    // A missing game is a 404; any other upstream failure renders ../error.tsx.
    const game = id === null ? null : await getVideoGame(id);
    if (!game) notFound();
    const inSeries = await seriesContext(
        game,
        (filter) => listVideoGames(filter).then((r) => r.videoGames),
        (x) => x.releasedAt,
    );

    return (
        <CatalogDetail
            title={game.title}
            series={
                inSeries ? (
                    <SeriesSection
                        current={game}
                        series={inSeries.series}
                        entries={inSeries.entries}
                        noun="Game"
                        href={(x) => `/games/${x.id}`}
                        label={(x) => x.title}
                    />
                ) : null
            }
            trail={mediaTrail('games', 'Games')}
            status={game.status}
            description={game.description}
            details={[
                {
                    label: game.platforms.length > 1 ? 'Platforms' : 'Platform',
                    value: game.platforms.join(', ') || '–',
                },
                { label: 'Released', value: formatDate(game.releasedAt) },
                { label: 'IGDB ID', value: game.igdbId || '–' },
                { label: 'Updated', value: formatDate(game.updatedAt) },
            ]}
            rated={game}
        />
    );
}
