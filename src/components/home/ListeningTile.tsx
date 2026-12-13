'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchListening, timeAgo } from '@/lib/listening';
import s from './Home.module.css';

/**
 * Spotify, as a Now-grid tile (#186). Renders nothing until there is a track
 * to show (still loading, Spotify unconfigured or down), and its row reflows.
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
    const track = live ?? last;
    if (!track) return null;

    return (
        <div className={`card-glow ${s.reveal} flex flex-col p-5 ${className}`}>
            <span className={s.label}>
                {live ? 'Listening now' : 'Last listened'}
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
                <p className="font-semibold leading-snug">{track.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    {track.artists.join(', ')}
                    {!live && last ? (
                        <> · {timeAgo(last.playedAt, dataUpdatedAt)}</>
                    ) : null}
                </p>
            </div>
        </div>
    );
}
