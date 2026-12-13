import { notFound } from 'next/navigation';
import { mediaTrail } from '@/components/Breadcrumbs';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import { getVideoGame } from '@/lib/catalog/server';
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

    return (
        <CatalogDetail
            title={game.title}
            trail={mediaTrail('games', 'Games')}
            status={game.status}
            description={game.description}
            details={[
                { label: 'Platform', value: game.platform || '–' },
                { label: 'Released', value: formatDate(game.releasedAt) },
                { label: 'IGDB ID', value: game.igdbId || '–' },
                { label: 'Updated', value: formatDate(game.updatedAt) },
            ]}
            rated={game}
        />
    );
}
