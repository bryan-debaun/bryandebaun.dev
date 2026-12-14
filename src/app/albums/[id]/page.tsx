import Link from 'next/link';
import { notFound } from 'next/navigation';
import { mediaTrail } from '@/components/Breadcrumbs';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import { ALBUM_TYPE_LABELS } from '@/components/catalog/albums';
import { getAlbum } from '@/lib/catalog/server';
import { parseId } from '@/lib/catalog/ids';
import { formatDate } from '@/lib/dates';
import { spotifyUrl } from '@/lib/catalog/music';

const linkClass = 'text-accent hover:underline';

/** An album: its cover, artists, release, and my rating (#205). */
export default async function AlbumPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const id = parseId((await params).id);
    // A missing album is a 404; any other upstream failure renders ../error.tsx.
    const album = id === null ? null : await getAlbum(id);
    if (!album) notFound();
    const artists = album.artists ?? [];
    const spotify = spotifyUrl('album', album.spotifyId);

    return (
        <CatalogDetail
            title={album.title}
            trail={mediaTrail('music', 'Music')}
            image={
                album.coverUrl
                    ? { src: album.coverUrl, alt: `Cover of ${album.title}` }
                    : undefined
            }
            status={album.status}
            description={album.description}
            details={[
                {
                    label: artists.length > 1 ? 'Artists' : 'Artist',
                    value: artists.length
                        ? artists.map((a, i) => (
                              <span key={a.id}>
                                  {i > 0 ? ', ' : null}
                                  <Link
                                      href={`/artists/${a.id}`}
                                      className={linkClass}
                                  >
                                      {a.name}
                                  </Link>
                              </span>
                          ))
                        : '–',
                },
                {
                    label: 'Type',
                    value:
                        ALBUM_TYPE_LABELS[album.albumType] ?? album.albumType,
                },
                { label: 'Released', value: formatDate(album.releasedAt) },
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
                { label: 'Updated', value: formatDate(album.updatedAt) },
            ]}
            rated={album}
        />
    );
}
