import { notFound } from 'next/navigation';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import { getContentCreator } from '@/lib/catalog/server';
import { parseId } from '@/lib/catalog/ids';
import { formatDate } from '@/lib/dates';

const isWebUrl = (url?: string): url is string =>
    !!url && /^https?:\/\//i.test(url);

export default async function CreatorPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const id = parseId((await params).id);
    // A missing creator is a 404; any other upstream failure renders ../error.tsx.
    const creator = id === null ? null : await getContentCreator(id);
    if (!creator) notFound();

    return (
        <CatalogDetail
            title={creator.name}
            backHref="/media"
            description={creator.description}
            details={[
                {
                    label: 'Website',
                    // Only web links become links: never a javascript: URL.
                    value: isWebUrl(creator.website) ? (
                        <a
                            href={creator.website}
                            className="text-[var(--color-norwegian-700)] hover:underline dark:text-[var(--color-white)]"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {creator.website}
                        </a>
                    ) : (
                        creator.website || '—'
                    ),
                },
                { label: 'Updated', value: formatDate(creator.updatedAt) },
            ]}
        />
    );
}
