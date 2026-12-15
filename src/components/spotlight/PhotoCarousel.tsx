'use client';

import Image from 'next/image';
import { type KeyboardEvent, useRef, useState } from 'react';
import type { SpotlightPhoto } from '@/lib/spotlight';

const controlClass =
    'inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-border text-lg leading-none transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:text-current';

function prefersReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
}

function Slide({
    photo,
    priority,
}: {
    photo: SpotlightPhoto;
    priority: boolean;
}) {
    return (
        <figure>
            <Image
                src={photo.image}
                alt={photo.alt}
                placeholder="blur"
                priority={priority}
                sizes="(min-width: 768px) 24rem, 100vw"
                className="aspect-[4/5] w-full rounded-lg object-cover"
            />
            {photo.caption ? (
                <figcaption className="mt-2 text-sm text-muted-foreground">
                    {photo.caption}
                </figcaption>
            ) : null}
        </figure>
    );
}

/**
 * An entry's photos, one at a time. The track is a native scroll-snap strip,
 * so touch swiping, trackpads and momentum come from the browser; the buttons,
 * dots and arrow keys move it, and the position is announced politely.
 * A single photo is just shown, with no controls.
 */
export default function PhotoCarousel({
    photos,
    name,
    priority = false,
}: {
    photos: SpotlightPhoto[];
    name: string;
    priority?: boolean;
}) {
    const track = useRef<HTMLDivElement>(null);
    // Where a button or key sent the track, until it gets there.
    const heading = useRef<number | null>(null);
    const [current, setCurrent] = useState(0);
    const count = photos.length;

    if (count === 0) return null;
    if (count === 1) return <Slide photo={photos[0]} priority={priority} />;

    function show(index: number) {
        const target = Math.max(0, Math.min(count - 1, index));
        setCurrent(target);
        heading.current = target;
        const el = track.current;
        el?.scrollTo?.({
            left: target * el.clientWidth,
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
    }

    function slideInView() {
        const el = track.current;
        if (!el || el.clientWidth === 0) return null;
        return Math.round(el.scrollLeft / el.clientWidth);
    }

    // Swipes and trackpad scrolls move the track directly; follow along. While
    // a smooth scroll is on its way somewhere, the slides it passes don't count
    // (a second click mid-glide must step on from the target, not from them).
    function onScroll() {
        const index = slideInView();
        if (index === null) return;
        if (heading.current !== null) {
            if (index !== heading.current) return;
            heading.current = null;
        }
        setCurrent(index);
    }

    // Whatever happened mid-glide (a swipe took over), settle on where it ended.
    function onScrollEnd() {
        heading.current = null;
        const index = slideInView();
        if (index !== null) setCurrent(index);
    }

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const moves: Record<string, number> = {
            ArrowLeft: current - 1,
            ArrowRight: current + 1,
            Home: 0,
            End: count - 1,
        };
        if (!(event.key in moves)) return;
        event.preventDefault();
        show(moves[event.key]);
    }

    return (
        <section
            aria-roledescription="carousel"
            aria-label={`Photos of ${name}`}
            className="space-y-3"
        >
            <div
                ref={track}
                // Focusable so keyboard users can scroll it (and arrow through).
                tabIndex={0}
                onScroll={onScroll}
                onScrollEnd={onScrollEnd}
                onKeyDown={onKeyDown}
                className="flex snap-x snap-mandatory overflow-x-auto rounded-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {photos.map((photo, i) => (
                    <div
                        key={photo.image.src}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${i + 1} of ${count}`}
                        className="w-full shrink-0 snap-center"
                    >
                        <Slide photo={photo} priority={priority && i === 0} />
                    </div>
                ))}
            </div>

            <div className="flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => show(current - 1)}
                    disabled={current === 0}
                    aria-label="Previous photo"
                    className={controlClass}
                >
                    <span aria-hidden="true">←</span>
                </button>
                <div className="flex flex-wrap justify-center">
                    {photos.map((photo, i) => (
                        <button
                            key={photo.image.src}
                            type="button"
                            onClick={() => show(i)}
                            aria-label={`Show photo ${i + 1}`}
                            aria-current={i === current ? 'true' : undefined}
                            className="group inline-flex size-6 cursor-pointer items-center justify-center rounded-full"
                        >
                            <span
                                className={`block size-2 rounded-full transition-colors ${
                                    i === current
                                        ? 'bg-accent'
                                        : 'bg-border group-hover:bg-muted-foreground'
                                }`}
                            />
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => show(current + 1)}
                    disabled={current === count - 1}
                    aria-label="Next photo"
                    className={controlClass}
                >
                    <span aria-hidden="true">→</span>
                </button>
            </div>
            <p className="sr-only" aria-live="polite">
                Photo {current + 1} of {count}
            </p>
        </section>
    );
}
