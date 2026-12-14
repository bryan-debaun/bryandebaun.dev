import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
    title: 'About | Bryan DeBaun',
    description:
        'Bryan DeBaun is a senior software engineer in the Kansas City area, building reliable, maintainable systems with domain- and behavior-driven design.',
};

const principles = [
    {
        title: 'Reliable by design',
        body: 'Software should be boring to run. I build for failure up front, with clear monitoring, graceful fallbacks and documentation someone can follow in the middle of the night.',
    },
    {
        title: 'Built to change',
        body: "Extensibility comes from clear boundaries. I favor clean architecture and small, well-named pieces, so the next feature, or the next engineer, doesn't have to fight the last one.",
    },
    {
        title: 'Domain- and behavior-driven',
        body: 'I model software in the language of the business it serves, and specify it as behavior: plain-language scenarios that double as tests, so the code says what it promises.',
    },
    {
        title: 'Teach as I go',
        body: "Code reviews, pairing and documentation are how a team gets better together. I'd rather leave behind a stronger team than a clever system.",
    },
];

const link = 'text-accent hover:underline';

/**
 * One section of the page: its label sits in the left margin (and stays put
 * while its section scrolls past on wide screens), the content beside it.
 */
function Row({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <section className="grid gap-x-12 gap-y-4 border-t border-border py-10 md:grid-cols-[10rem_1fr]">
            <h2 className="font-mono text-[0.72rem] font-medium uppercase tracking-[0.12em] text-muted-foreground md:sticky md:top-24 md:self-start">
                {label}
            </h2>
            <div>{children}</div>
        </section>
    );
}

export default function About() {
    return (
        <article className="pb-8">
            <header className="pb-12 pt-4 md:pt-10">
                <h1 className="eyebrow font-normal leading-normal">About</h1>
                <p className="mt-6 max-w-3xl text-[clamp(1.35rem,2.6vw,1.9rem)] font-medium leading-snug tracking-tight text-foreground">
                    I&apos;m Bryan DeBaun, a senior software engineer in the
                    Kansas City area. For more than ten years I&apos;ve built
                    the systems businesses quietly depend on: grain settlements,
                    prescription monitoring for state health programs, and
                    marketing platforms that send millions of messages a month.
                </p>
                <p className="lead mt-6 max-w-2xl">
                    Today I&apos;m at Ascend Learning, building cloud-native
                    apps for education and professional certification. This site
                    is my workshop: everything on it, from the reading library
                    to the API behind it, is something I built and run myself.
                </p>
            </header>

            <Row label="Why BAD">
                <p className="max-w-2xl text-lg leading-relaxed">
                    BAD: Bryan A. DeBaun. Initials that spell words run in my
                    family, and mine came with a little irony built in. It took
                    some growing into, but it&apos;s become a word I&apos;m
                    happy to call my own.
                </p>
            </Row>

            <Row label="How I work">
                <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
                    {principles.map((p, i) => (
                        <li key={p.title}>
                            <span
                                aria-hidden="true"
                                className="font-mono text-sm text-accent"
                            >
                                {String(i + 1).padStart(2, '0')}
                            </span>
                            <h3 className="mt-2 text-lg font-semibold">
                                {p.title}
                            </h3>
                            <p className="mt-2 text-muted-foreground">
                                {p.body}
                            </p>
                        </li>
                    ))}
                </ol>
            </Row>

            <Row label="Off the clock">
                <p className="max-w-2xl text-lg leading-relaxed">
                    I{' '}
                    <Link href="/writing" className={link}>
                        write
                    </Link>{' '}
                    about whatever I&apos;m thinking through, from soccer
                    statistics to mental health. I also keep a rated{' '}
                    <Link href="/media" className={link}>
                        library
                    </Link>{' '}
                    of the books, movies, games and albums I get through, with
                    short notes on each.
                </p>
            </Row>

            <Row label="Get in touch">
                <p className="max-w-2xl text-lg leading-relaxed">
                    The best way to reach me is the{' '}
                    <Link href="/contact" className={link}>
                        contact form
                    </Link>
                    . My{' '}
                    <Link href="/resume" className={link}>
                        résumé
                    </Link>{' '}
                    is here too, and you can request the full version from that
                    page.
                </p>
            </Row>
        </article>
    );
}
