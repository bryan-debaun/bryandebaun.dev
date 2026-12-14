import Link from 'next/link';
import { notFound } from 'next/navigation';
import { mediaTrail } from '@/components/Breadcrumbs';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import { ALBUM_TYPE_LABELS, yearOf } from '@/components/catalog/albums';
import { getArtist, listAlbums } from '@/lib/catalog/server';
import { parseId } from '@/lib/catalog/ids';
import { formatDate } from '@/lib/dates';
import { byRelease, isWebUrl, spotifyUrl } from '@/lib/catalog/music';

const linkClass = 'text-accent hover:underline';

/** An artist: bio, links, my rating, and their albums in release order (#205). */
export default async function ArtistPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const id = parseId((await params).id);
    // A missing artist is a 404; any other upstream failure renders ../error.tsx.
    const artist = id === null ? null : await getArtist(id);
    if (!artist) notFound();
    const albums = byRelease(
        (await listAlbums({ artistId: artist.id })).albums,
    );
    const spotify = spotifyUrl('artist', artist.spotifyId);

    return (
        <CatalogDetail
            title={artist.name}
            trail={mediaTrail('music', 'Music')}
            image={
                artist.imageUrl
                    ? { src: artist.imageUrl, alt: artist.name }
                    : undefined
            }
            description={artist.bio}
            details={[
                {
                    label: 'Website',
                    value:
                        artist.website && isWebUrl(artist.website) ? (
                            <a
                                href={artist.website}
                                className={linkClass}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {artist.website.replace(/^https?:\/\//, '')}
                            </a>
                        ) : (
                            '–'
                        ),
                },
                {
                    label: 'Spotify',
                    value: spotify ? (
                        <a
                            href={spotify}
                            className={linkClass}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Listen on Spotify
                        </a>
                    ) : (
                        '–'
                    ),
                },
                { label: 'Updated', value: formatDate(artist.updatedAt) },
            ]}
            rated={artist}
        >
            <section className="mb-6">
                <h2 id="artist-albums" className="text-lg font-medium">
                    Albums
                </h2>
                {albums.length ? (
                    <ol
                        aria-labelledby="artist-albums"
                        className="mt-2 space-y-1 text-sm"
                    >
                        {albums.map((a) => {
                            const year = yearOf(a.releasedAt);
                            const type =
                                a.albumType && a.albumType !== 'ALBUM'
                                    ? ALBUM_TYPE_LABELS[a.albumType]
                                    : undefined;
                            const extra = [year, type].filter(Boolean);
                            return (
                                <li key={a.id}>
                                    <Link
                                        href={`/albums/${a.id}`}
                                        className={linkClass}
                                    >
                                        {a.title}
                                    </Link>
                                    {extra.length ? (
                                        <span className="text-muted-foreground">
                                            {' '}
                                            ({extra.join(', ')})
                                        </span>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ol>
                ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                        No albums listed
                    </p>
                )}
            </section>
        </CatalogDetail>
    );
}
