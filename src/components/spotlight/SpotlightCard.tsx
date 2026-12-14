import Image from 'next/image';
import Link from 'next/link';
import {
    isExternal,
    type SpotlightEntry,
    type SpotlightLink,
} from '@/lib/spotlight';

const linkClass =
    'font-medium text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent';

function EntryLink({ link }: { link: SpotlightLink }) {
    if (!isExternal(link.href)) {
        return (
            <Link href={link.href} className={linkClass}>
                {link.label}
            </Link>
        );
    }
    return (
        <a href={link.href} className={linkClass} rel="noopener noreferrer">
            {link.label}
            <span aria-hidden="true"> ↗</span>
        </a>
    );
}

/**
 * One Spotlight entry: photos beside who they are and where to find them.
 * The first entry's first photo loads eagerly (it's above the fold).
 */
export default function SpotlightCard({
    entry,
    priority = false,
}: {
    entry: SpotlightEntry;
    priority?: boolean;
}) {
    const headingId = `${entry.slug}-name`;
    const [lead, ...more] = entry.photos;

    return (
        <article
            id={entry.slug}
            aria-labelledby={headingId}
            className={`grid scroll-mt-24 gap-8 rounded-xl border border-border bg-surface p-6 md:p-8 ${
                lead ? 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''
            }`}
        >
            {lead ? (
                <div className="space-y-3">
                    <figure>
                        <Image
                            src={lead.image}
                            alt={lead.alt}
                            placeholder="blur"
                            priority={priority}
                            sizes="(min-width: 768px) 24rem, 100vw"
                            className="aspect-[4/5] w-full rounded-lg object-cover"
                        />
                        {lead.caption ? (
                            <figcaption className="mt-2 text-sm text-muted-foreground">
                                {lead.caption}
                            </figcaption>
                        ) : null}
                    </figure>
                    {more.length > 0 ? (
                        <ul className="grid list-none grid-cols-3 gap-3 p-0">
                            {more.map((photo) => (
                                <li key={photo.image.src}>
                                    <Image
                                        src={photo.image}
                                        alt={photo.alt}
                                        placeholder="blur"
                                        sizes="8rem"
                                        className="aspect-square w-full rounded-md object-cover"
                                    />
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
            ) : null}

            <div className="min-w-0 space-y-5">
                <header>
                    <h2
                        id={headingId}
                        className="text-3xl font-semibold tracking-tight"
                    >
                        {entry.name}
                    </h2>
                    <p className="lead mt-2">{entry.summary}</p>
                </header>

                {entry.facts.length > 0 ? (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                        {entry.facts.map((fact) => (
                            <div key={fact.label} className="contents">
                                <dt className="font-mono text-[0.72rem] uppercase tracking-[0.12em] text-muted-foreground leading-6">
                                    {fact.label}
                                </dt>
                                <dd className="leading-6">{fact.value}</dd>
                            </div>
                        ))}
                    </dl>
                ) : null}

                {entry.description.map((paragraph) => (
                    <p
                        key={paragraph.slice(0, 40)}
                        className="max-w-prose text-lg leading-relaxed"
                    >
                        {paragraph}
                    </p>
                ))}

                {entry.links.length > 0 ? (
                    <ul
                        aria-label={`${entry.name} elsewhere`}
                        className="flex list-none flex-wrap gap-x-6 gap-y-2 p-0"
                    >
                        {entry.links.map((link) => (
                            <li key={link.href}>
                                <EntryLink link={link} />
                            </li>
                        ))}
                    </ul>
                ) : null}
            </div>
        </article>
    );
}
