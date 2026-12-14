import type { AlbumTrack } from '@bryandebaun/mcp-client';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { mediaTrail } from '@/components/Breadcrumbs';
import CatalogDetail from '@/components/catalog/CatalogDetail';
import { ALBUM_TYPE_LABELS } from '@/components/catalog/albums';
import { getAlbum } from '@/lib/catalog/server';
import { parseId } from '@/lib/catalog/ids';
import { formatDate } from '@/lib/dates';
import { formatLength, spotifyUrl } from '@/lib/catalog/music';

const linkClass = 'text-accent hover:underline';

const MUSICBRAINZ_ID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The tracks grouped by disc, discs in order (the server sends them sorted). */
function byDisc(tracks: AlbumTrack[]): [number, AlbumTrack[]][] {
    const discs = new Map<number, AlbumTrack[]>();
    for (const t of tracks)
        discs.set(t.disc, [...(discs.get(t.disc) ?? []), t]);
    return [...discs.entries()].sort(([a], [b]) => a - b);
}

/** One disc's tracks: number, title, length. */
function TrackList({ tracks, label }: { tracks: AlbumTrack[]; label: string }) {
    return (
        <ol aria-label={label} className="mt-2 space-y-1 text-sm">
            {tracks.map((t) => {
                const length = formatLength(t.lengthMs);
                return (
                    <li key={`${t.disc}-${t.position}`} className="flex gap-3">
                        <span
                            aria-hidden="true"
                            className="w-8 shrink-0 text-right tabular-nums text-muted-foreground"
                        >
                            {t.number}
                        </span>
                        <span className="flex-1">{t.title}</span>
                        {length ? (
                            <span className="tabular-nums text-muted-foreground">
                                {length}
                            </span>
                        ) : null}
                    </li>
                );
            })}
        </ol>
    );
}

/** An album: its cover, artists, release, track list and my rating (#205). */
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
    const tracks = album.tracks ?? [];
    const discs = byDisc(tracks);
    const runtime = formatLength(
        tracks.every((t) => typeof t.lengthMs === 'number')
            ? tracks.reduce((sum, t) => sum + (t.lengthMs ?? 0), 0)
            : null,
    );
    const musicbrainz =
        album.musicbrainzId && MUSICBRAINZ_ID.test(album.musicbrainzId)
            ? `https://musicbrainz.org/release-group/${album.musicbrainzId}`
            : undefined;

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
                {
                    label: 'MusicBrainz',
                    value: musicbrainz ? (
                        <a
                            href={musicbrainz}
                            className={linkClass}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            View on MusicBrainz
                        </a>
                    ) : (
                        '–'
                    ),
                },
                { label: 'Updated', value: formatDate(album.updatedAt) },
            ]}
            rated={album}
        >
            {tracks.length ? (
                <section className="mb-6" aria-labelledby="album-tracks">
                    <h2 id="album-tracks" className="text-lg font-medium">
                        Tracks
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {tracks.length}{' '}
                        {tracks.length === 1 ? 'track' : 'tracks'}
                        {runtime ? `, ${runtime}` : null}
                    </p>
                    {discs.length > 1 ? (
                        discs.map(([disc, list]) => (
                            <div key={disc} className="mt-3">
                                <h3 className="text-sm font-medium">
                                    Disc {disc}
                                </h3>
                                <TrackList
                                    tracks={list}
                                    label={`Disc ${disc}`}
                                />
                            </div>
                        ))
                    ) : (
                        <TrackList tracks={tracks} label="Tracks" />
                    )}
                </section>
            ) : null}
        </CatalogDetail>
    );
}
