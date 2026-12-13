'use client';

import Link from 'next/link';
import { useRef } from 'react';
import WolfMark from '@/components/brand/WolfMark';
import s from './Home.module.css';

/**
 * The home page hero (#69): the copy, and the wolf as hero art in its own
 * pool of cobalt light. On a fine pointer the light leans toward the cursor;
 * touch screens get the still version, and phones get a smaller mark above
 * the name instead of a second column.
 */
export default function HeroWolf() {
    const stage = useRef<HTMLDivElement>(null);

    const onPointerMove = (e: React.PointerEvent) => {
        if (e.pointerType !== 'mouse' || !stage.current) return;
        const r = stage.current.getBoundingClientRect();
        // Lean the light at most a quarter of the way toward the pointer.
        const x = 50 + ((e.clientX - r.left) / r.width - 0.5) * 50;
        const y = 45 + ((e.clientY - r.top) / r.height - 0.5) * 50;
        stage.current.style.setProperty(
            '--gx',
            `${Math.max(20, Math.min(80, x))}%`,
        );
        stage.current.style.setProperty(
            '--gy',
            `${Math.max(20, Math.min(80, y))}%`,
        );
    };

    return (
        <section
            className="grid items-center gap-8 py-6 md:grid-cols-[1.2fr_0.8fr] md:py-12"
            onPointerMove={onPointerMove}
        >
            <div>
                <WolfMark className="mb-6 h-14 w-auto md:hidden" />
                <p className="eyebrow">Software engineer</p>
                <h1 className="mt-4 text-[clamp(2.5rem,6vw,4rem)]">
                    Hi, I&apos;m{' '}
                    <span className="text-gradient">Bryan DeBaun</span>.
                </h1>
                <p className="lead mt-5 max-w-xl">
                    A Software Engineer focused on building reliable, scalable
                    web apps and developer tools. This site is where I share my
                    projects, writing, and what I&apos;m reading.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Link href="/projects" className="btn btn--primary">
                        See projects
                    </Link>
                    <Link href="/writing" className="btn">
                        Read the writing
                    </Link>
                </div>
            </div>
            <div ref={stage} className={`${s.wolfStage} hidden md:grid`}>
                <WolfMark />
            </div>
        </section>
    );
}
