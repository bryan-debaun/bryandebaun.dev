import type { Metadata } from 'next';
import Constellation from '@/components/projects/Constellation';
import Card from '@/components/Card';
import RepoCard from '@/components/RepoCard';
import type { Repo } from '@/lib/github';
import { getShowcaseRepos } from '@/lib/github';

export const metadata: Metadata = {
    title: 'Projects | Bryan DeBaun',
    description:
        'Projects by Bryan DeBaun, mapped as a constellation: this website and the MCP server and API behind it.',
};

const curatedFallback: Repo[] = [
    {
        name: 'bryandebaun.dev',
        description:
            'This website: Next.js, React, TypeScript and Tailwind, with its content served by the MCP server.',
        html_url: 'https://github.com/bryan-debaun/bryandebaun.dev',
        homepage: null,
        archived: false,
        fork: false,
        topics: [],
    },
    {
        name: 'mcp-server',
        description:
            'A Model Context Protocol server and HTTP API for this site, plus GitHub Issues and Projects automation.',
        html_url: 'https://github.com/bryan-debaun/mcp-server',
        homepage: null,
        archived: false,
        fork: false,
        topics: [],
    },
];

export default async function Projects() {
    let repos = curatedFallback;
    try {
        const fetched = await getShowcaseRepos('bryan-debaun', {
            revalidateSeconds: 86400,
        });
        if (fetched && fetched.length > 0) {
            repos = fetched;
        }
    } catch (err) {
        // Swallow errors and keep the curated fallback
        console.warn('Failed to fetch GitHub repos for Projects page:', err);
    }

    return (
        <div className="space-y-14 pb-8 pt-4 md:pt-10">
            <header>
                <h1 className="eyebrow font-normal leading-normal">Projects</h1>
                <p className="mt-6 max-w-3xl text-[clamp(1.35rem,2.6vw,1.9rem)] font-medium leading-snug tracking-tight">
                    My projects form a small constellation: each star is a
                    project, and each line is a real connection between two of
                    them.
                </p>
                <p className="lead mt-4 max-w-2xl">
                    Point at a star, or tap it, to see what it is and what it
                    talks to.
                </p>
            </header>

            <Constellation />

            <section aria-labelledby="site-heading">
                <h2
                    id="site-heading"
                    className="font-mono text-[0.72rem] font-medium uppercase tracking-[0.12em] text-muted-foreground"
                >
                    Try it here
                </h2>
                <ul className="mt-4 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
                    <li className="min-w-0">
                        <Card
                            href="/lumisona"
                            title="Lumisona"
                            description="An invented ink script. Type some English and see it written with a brush, in plain ink or in color."
                        />
                    </li>
                </ul>
            </section>

            <section aria-labelledby="github-heading">
                <h2
                    id="github-heading"
                    className="font-mono text-[0.72rem] font-medium uppercase tracking-[0.12em] text-muted-foreground"
                >
                    On GitHub
                </h2>
                <ul className="mt-4 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
                    {repos.map((r) => (
                        <li key={r.name} className="min-w-0">
                            <RepoCard repo={r} />
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
