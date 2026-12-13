/**
 * The project constellation's data (#69): each star is a project, each link
 * a real runtime connection between two of them. Positions are percentages of
 * the sky, so the same map works at any size. Only public repos are drawn;
 * add a star (and its links) here when another project goes public.
 */

export type Star = {
    id: string;
    name: string;
    kind: string;
    x: number;
    y: number;
    description: string;
    stack: string[];
    repo: string;
};

export type StarLink = {
    /** Data flows from here... */
    from: string;
    /** ...to here. */
    to: string;
    label: string;
};

export const STARS: Star[] = [
    {
        id: 'bryandebaun.dev',
        name: 'BryanDeBaun.dev',
        kind: 'This website',
        x: 22,
        y: 66,
        description:
            'My personal site and reading library, with a Supabase-backed admin, passkey sign-in, and automated accessibility and visual-regression tests.',
        stack: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'Supabase'],
        repo: 'https://github.com/bryan-debaun/bryandebaun.dev',
    },
    {
        id: 'mcp-server',
        name: 'BAD MCP Server',
        kind: 'API and MCP server',
        x: 78,
        y: 32,
        description:
            'A Model Context Protocol server and HTTP API. It serves the books, articles and media behind this site, and automates GitHub Issues and Projects across my repos.',
        stack: ['MCP', 'Node.js', 'TypeScript', 'Prisma', 'tsoa'],
        repo: 'https://github.com/bryan-debaun/mcp-server',
    },
];

export const LINKS: StarLink[] = [
    {
        from: 'mcp-server',
        to: 'bryandebaun.dev',
        label: 'data over HTTP',
    },
];
