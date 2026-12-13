'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchListening, timeAgo } from '@/lib/listening';
import s from './Home.module.css';

/**
 * Spotify, as a Now-grid tile (#186): what's playing, else the last listen,
 * else the latest liked song. Renders nothing until there is a track to show
 * (still loading, Spotify unconfigured or down), and its row reflows.
 */
export default function ListeningTile({ className = '' }) {
    const { data, dataUpdatedAt } = useQuery({
        queryKey: ['now-playing'],
        queryFn: fetchListening,
        refetchInterval: 30_000,
        retry: false,
    });
    const live = data?.nowPlaying ?? null;
    const last = data?.recent[0] ?? null;
    const liked = data?.liked[0] ?? null;
    const track = live ?? last ?? liked;
    if (!track) return null;

    const label = live
        ? 'Listening now'
        : last
          ? 'Last listened'
          : 'Latest favorite';
    const when = live
        ? null
        : last
          ? timeAgo(last.playedAt, dataUpdatedAt)
          : liked
            ? `liked ${timeAgo(liked.likedAt, dataUpdatedAt)}`
            : null;

    return (
        <div className={`card-glow ${s.reveal} flex flex-col p-5 ${className}`}>
            <span className={s.label}>
                {label}
                {live ? (
                    <span
                        className="now-playing-eq text-accent"
                        aria-hidden="true"
                    >
                        <span />
                        <span />
                        <span />
                    </span>
                ) : null}
            </span>
            <div className="mt-3">
                <p className="font-semibold leading-snug">
                    {track.url ? (
                        <a
                            href={track.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="transition-colors hover:text-accent"
                        >
                            {track.title}
                            <span
                                aria-hidden="true"
                                className="ml-1 text-xs text-muted-foreground"
                            >
                                ↗
                            </span>
                            <span className="sr-only"> (opens in Spotify)</span>
                        </a>
                    ) : (
                        track.title
                    )}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                    {track.artists.join(', ')}
                    {when ? <> · {when}</> : null}
                </p>
            </div>
        </div>
    );
}
