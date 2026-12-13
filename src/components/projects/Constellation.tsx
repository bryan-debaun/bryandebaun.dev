'use client';

import { useState } from 'react';
import s from './Constellation.module.css';
import { LINKS, STARS, type Star } from './stars';

/**
 * Background dust, placed by a fixed-seed generator so the server and the
 * browser draw the same sky (no hydration mismatch).
 */
const DUST = (() => {
    let seed = 7;
    const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    return Array.from({ length: 70 }, (_, i) => ({
        left: rand() * 100,
        top: rand() * 100,
        size: rand() < 0.85 ? 1 : 2,
        opacity: 0.2 + rand() * 0.5,
        twinkle: i % 6 === 0,
        delay: rand() * 3,
    }));
})();

const byId = new Map(STARS.map((star) => [star.id, star]));

/** Every link touching a star, with the star at its other end. */
function connections(star: Star) {
    return LINKS.flatMap((l) => {
        if (l.from === star.id) {
            const other = byId.get(l.to);
            return other ? [{ other, text: `Serves data to` }] : [];
        }
        if (l.to === star.id) {
            const other = byId.get(l.from);
            return other ? [{ other, text: `Gets its data from` }] : [];
        }
        return [];
    });
}

/**
 * The project constellation (#69): public projects as stars, real runtime
 * connections as the lines between them, with data drifting along each line
 * in the direction it flows. Pointing at, focusing or tapping a star shows
 * its details beside the sky.
 */
export default function Constellation() {
    const [selectedId, setSelectedId] = useState(STARS[0].id);
    const selected = byId.get(selectedId) ?? STARS[0];

    return (
        <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
            <div
                role="group"
                aria-label="Project map"
                className={`${s.sky} aspect-[4/3] sm:aspect-[2/1] lg:aspect-auto lg:min-h-[22rem]`}
            >
                {DUST.map((d, i) => (
                    <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative list
                        key={i}
                        aria-hidden="true"
                        className={`${s.dust} ${d.twinkle ? s.twinkle : ''}`}
                        style={{
                            left: `${d.left}%`,
                            top: `${d.top}%`,
                            width: d.size,
                            height: d.size,
                            opacity: d.opacity,
                            animationDelay: `${d.delay}s`,
                        }}
                    />
                ))}

                <svg
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                >
                    {LINKS.map((l) => {
                        const a = byId.get(l.from);
                        const b = byId.get(l.to);
                        if (!a || !b) return null;
                        const active =
                            selected.id === a.id || selected.id === b.id;
                        return (
                            <g
                                key={`${l.from}-${l.to}`}
                                className={active ? s.active : undefined}
                            >
                                <line
                                    className={s.link}
                                    x1={a.x}
                                    y1={a.y}
                                    x2={b.x}
                                    y2={b.y}
                                    vectorEffect="non-scaling-stroke"
                                />
                                <line
                                    className={s.flow}
                                    x1={a.x}
                                    y1={a.y}
                                    x2={b.x}
                                    y2={b.y}
                                    vectorEffect="non-scaling-stroke"
                                />
                            </g>
                        );
                    })}
                </svg>

                {LINKS.map((l) => {
                    const a = byId.get(l.from);
                    const b = byId.get(l.to);
                    if (!a || !b) return null;
                    return (
                        <span
                            key={`${l.from}-${l.to}-label`}
                            aria-hidden="true"
                            className={`${s.linkLabel} hidden sm:block`}
                            style={{
                                left: `${(a.x + b.x) / 2}%`,
                                top: `${(a.y + b.y) / 2}%`,
                            }}
                        >
                            {l.label}
                        </span>
                    );
                })}

                {STARS.map((star) => (
                    <button
                        key={star.id}
                        type="button"
                        className={s.star}
                        style={{ left: `${star.x}%`, top: `${star.y}%` }}
                        aria-pressed={star.id === selected.id}
                        aria-controls="constellation-detail"
                        onClick={() => setSelectedId(star.id)}
                        onFocus={() => setSelectedId(star.id)}
                        onPointerEnter={(e) => {
                            if (e.pointerType === 'mouse')
                                setSelectedId(star.id);
                        }}
                    >
                        <span className={s.point} aria-hidden="true" />
                        <span className={s.starName}>{star.name}</span>
                    </button>
                ))}
            </div>

            <section
                id="constellation-detail"
                aria-live="polite"
                aria-label="Selected project"
                className="card-glow flex flex-col p-6"
            >
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.1em] text-muted-foreground">
                    {selected.kind}
                </p>
                <h2 className="mt-2 text-2xl">{selected.name}</h2>
                <p className="mt-3 text-muted-foreground">
                    {selected.description}
                </p>
                <ul className="mt-4 flex flex-wrap gap-1.5">
                    {selected.stack.map((t) => (
                        <li
                            key={t}
                            className="rounded-full bg-accent-subtle px-2.5 py-0.5 font-mono text-[0.7rem] text-accent"
                        >
                            {t}
                        </li>
                    ))}
                </ul>
                {connections(selected).map(({ other, text }) => (
                    <p key={other.id} className="mt-4 text-sm">
                        <span className="text-muted-foreground">{text} </span>
                        <button
                            type="button"
                            className="cursor-pointer font-medium text-accent hover:underline"
                            onClick={() => setSelectedId(other.id)}
                        >
                            {other.name}
                        </button>
                    </p>
                ))}
                <a
                    href={selected.repo}
                    className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-medium text-accent hover:underline"
                >
                    View on GitHub ↗
                </a>
            </section>
        </div>
    );
}
