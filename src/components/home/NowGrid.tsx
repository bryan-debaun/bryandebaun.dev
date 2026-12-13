import Link from 'next/link';
import { formatDate } from '@/lib/dates';
import type { HomeData } from '@/lib/services/home';
import ListeningTile from './ListeningTile';
import s from './Home.module.css';

/**
 * The home page's bento grid of what's current (#69), from data the site
 * already has. A tile with nothing to say is left out rather than shown empty,
 * so both rows are flex-wrap: whatever tiles remain grow to fill the row, and
 * there are never holes. The DOM order is the order a phone reads them in.
 */
function Tile({
    href,
    className = '',
    children,
}: {
    href?: string;
    className?: string;
    children: React.ReactNode;
}) {
    const cls = `card-glow ${s.reveal} flex flex-col p-5 no-underline text-foreground ${className}`;
    return href ? (
        <Link href={href} className={cls}>
            {children}
        </Link>
    ) : (
        <div className={cls}>{children}</div>
    );
}

const plural = (n: number, one: string, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;

export default function NowGrid({ data }: { data: HomeData }) {
    const { article, project, reading, library } = data;
    const libraryTotal = library.books + library.movies + library.games;

    return (
        // data-visual-ignore: the grid is live data, so the visual baseline for
        // `/` covers the hero and chrome only (tests/visual hides it).
        <section
            aria-labelledby="now-heading"
            className="pb-8 md:pb-16"
            data-visual-ignore
        >
            <h2 id="now-heading" className="sr-only">
                What I&apos;m up to
            </h2>
            <div className="space-y-4">
                <div className="flex flex-wrap gap-4">
                    {article ? (
                        <Tile
                            href={`/writing/${article.slug}`}
                            className="grow-[2] basis-[28rem] md:p-7"
                        >
                            <span className={s.label}>Latest writing</span>
                            <h3 className="mt-4 text-[clamp(1.4rem,3vw,2rem)] leading-tight">
                                {article.title}
                            </h3>
                            {article.summary ? (
                                <p className="mt-3 max-w-prose text-muted-foreground">
                                    {article.summary}
                                </p>
                            ) : null}
                            <div className="mt-auto flex flex-wrap items-center gap-2 pt-6 text-xs text-muted-foreground">
                                {article.publishedAt ? (
                                    <time dateTime={article.publishedAt}>
                                        {formatDate(article.publishedAt)}
                                    </time>
                                ) : null}
                                {article.tags.slice(0, 3).map((t) => (
                                    <span
                                        key={t}
                                        className="rounded-full bg-accent-subtle px-2.5 py-0.5 font-mono text-[0.7rem] text-accent"
                                    >
                                        {t}
                                    </span>
                                ))}
                            </div>
                        </Tile>
                    ) : null}
                    <ListeningTile className="grow basis-64" />
                </div>

                <div className="flex flex-wrap gap-4">
                    {project ? (
                        <Tile href={project.html_url} className="grow basis-52">
                            <span className={s.label}>Building</span>
                            <p className="mt-3 font-mono text-lg font-semibold">
                                {project.name}
                            </p>
                            {project.description ? (
                                <p className="mt-2 text-sm text-muted-foreground">
                                    {project.description}
                                </p>
                            ) : null}
                        </Tile>
                    ) : null}

                    {reading.length ? (
                        <Tile href="/media" className="grow basis-52">
                            <span className={s.label}>Reading</span>
                            <ul className="mt-3 space-y-2">
                                {reading.slice(0, 2).map((b) => (
                                    <li key={b.id}>
                                        <p className="font-semibold leading-snug">
                                            {b.title}
                                        </p>
                                        {b.author ? (
                                            <p className="text-sm text-muted-foreground">
                                                {b.author}
                                            </p>
                                        ) : null}
                                    </li>
                                ))}
                            </ul>
                        </Tile>
                    ) : null}

                    {libraryTotal ? (
                        <Tile href="/media" className="grow basis-52">
                            <span className={s.label}>In the library</span>
                            <p className={`${s.stat} mt-3`}>{libraryTotal}</p>
                            <p className="mt-2 text-sm text-muted-foreground">
                                {[
                                    plural(library.books, 'book'),
                                    plural(library.movies, 'movie'),
                                    plural(library.games, 'game'),
                                ].join(' · ')}
                            </p>
                            {library.ratedThisYear ? (
                                <p className="mt-auto pt-3 text-xs text-muted-foreground">
                                    {library.ratedThisYear} rated in{' '}
                                    {library.year}
                                </p>
                            ) : null}
                        </Tile>
                    ) : null}

                    <Tile className="grow basis-52">
                        <span className={s.label}>Elsewhere</span>
                        <ul className="mt-3 space-y-1.5 text-sm">
                            <li>
                                <a
                                    href="https://github.com/bryan-debaun"
                                    className="text-accent"
                                >
                                    GitHub ↗
                                </a>
                            </li>
                            <li>
                                <a href="/rss.xml" className="text-accent">
                                    RSS feed
                                </a>
                            </li>
                            <li>
                                <Link href="/contact" className="text-accent">
                                    Get in touch
                                </Link>
                            </li>
                        </ul>
                    </Tile>
                </div>
            </div>
        </section>
    );
}
