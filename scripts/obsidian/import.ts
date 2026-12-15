/**
 * Import Obsidian notes as articles (#10).
 *
 *   pnpm obsidian:import --vault <dir>               # dry run: what would change
 *   pnpm obsidian:import --vault <dir> --out <dir>   # also write the converted Markdown
 *   pnpm obsidian:import --vault <dir> --apply       # create or update the articles
 *
 * Only notes with `publish: true` in their frontmatter are read past the
 * frontmatter (see `convert.ts`). `--apply` creates new articles as **drafts**
 * and updates existing ones in place, keeping their status: publishing stays a
 * step taken in the admin editor. It never deletes an article.
 *
 * `--apply` writes as an admin: it signs in to Supabase with ADMIN_EMAIL and
 * ADMIN_PASSWORD (password sign-in, like the integration suite's admin) and
 * calls the MCP server with that JWT plus MCP_API_KEY. `pnpm env:pull` puts
 * the Supabase and MCP settings in `.env.local`; the admin login is yours to
 * add. The vault defaults to OBSIDIAN_VAULT.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Article } from '@bryandebaun/mcp-client';
import { type ArticleDraft, convertVault } from './convert';
import { readVault } from './vault';

type Options = { vault: string; out?: string; apply: boolean };

function parseArgs(argv: string[]): Options {
    const value = (flag: string) => {
        const i = argv.indexOf(flag);
        return i === -1 ? undefined : argv[i + 1];
    };
    const vault = value('--vault') ?? process.env.OBSIDIAN_VAULT;
    if (!vault) {
        throw new Error('Name the vault: --vault <dir> or OBSIDIAN_VAULT.');
    }
    return { vault, out: value('--out'), apply: argv.includes('--apply') };
}

function loadEnvLocal() {
    const file = path.join(process.cwd(), '.env.local');
    if (fs.existsSync(file)) process.loadEnvFile(file);
}

function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set.`);
    return value;
}

// Loaded only for --apply: the client package is ESM-only and this script
// runs as CommonJS, and a dry run needs neither of them.
async function adminClient() {
    const { createClient } = await import('@supabase/supabase-js');
    const mcp = await import('@bryandebaun/mcp-client');
    const supabase = createClient(
        required('NEXT_PUBLIC_SUPABASE_URL'),
        required('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
        { auth: { persistSession: false } },
    );
    const { data, error } = await supabase.auth.signInWithPassword({
        email: required('ADMIN_EMAIL'),
        password: required('ADMIN_PASSWORD'),
    });
    if (error || !data.session) {
        throw new Error(`Admin sign-in failed: ${error?.message ?? 'no session'}`);
    }
    const api = mcp.createMcpClient({
        baseURL: process.env.MCP_BASE_URL || 'https://bad-mcp.onrender.com',
        apiKey: required('MCP_API_KEY'),
        userToken: data.session.access_token,
    });
    return { api, enums: mcp };
}

type Admin = Awaited<ReturnType<typeof adminClient>>;

async function existing(
    { api, enums }: Admin,
    slug: string,
): Promise<Article | null> {
    try {
        const res = await api.api.getArticle(slug, {
            status: enums.ArticleReadStatus.All,
        });
        return res.data;
    } catch (e) {
        const status = (e as { response?: { status?: number } }).response
            ?.status;
        if (status === 404) return null;
        throw e;
    }
}

function changed(article: Article, draft: ArticleDraft): boolean {
    return (
        article.title !== draft.title ||
        article.body !== draft.body ||
        (article.summary ?? undefined) !== draft.summary ||
        article.tags.join('\n') !== draft.tags.join('\n')
    );
}

async function apply(drafts: ArticleDraft[]) {
    const admin = await adminClient();
    const { api } = admin;
    for (const draft of drafts) {
        const { source, ...fields } = draft;
        const current = await existing(admin, draft.slug);
        if (!current) {
            await api.api.createArticle({
                ...fields,
                status: admin.enums.ArticleStatus.Draft,
            });
            console.log(`  created  ${draft.slug} (draft)  ← ${source}`);
        } else if (changed(current, draft)) {
            const { slug: _slug, ...update } = fields;
            await api.api.updateArticle(draft.slug, update);
            console.log(`  updated  ${draft.slug} (${current.status})  ← ${source}`);
        } else {
            console.log(`  same     ${draft.slug}`);
        }
    }
}

async function main() {
    loadEnvLocal();
    const options = parseArgs(process.argv.slice(2));
    const notes = readVault(options.vault);
    const { converted, skipped, errors } = convertVault(notes);

    console.log(
        `${notes.length} notes: ${converted.length} to publish, ${skipped} not marked publish: true.`,
    );
    for (const { article, warnings } of converted) {
        console.log(`- ${article.slug}  "${article.title}"  ← ${article.source}`);
        for (const w of warnings) console.log(`    ! ${w}`);
    }
    for (const e of errors) console.error(`  ✗ ${e}`);

    if (options.out) {
        fs.mkdirSync(options.out, { recursive: true });
        for (const { article } of converted) {
            fs.writeFileSync(
                path.join(options.out, `${article.slug}.md`),
                article.body,
            );
        }
        console.log(`Wrote ${converted.length} files to ${options.out}.`);
    }

    if (errors.length > 0) process.exit(1);
    if (!options.apply) {
        console.log('Dry run: nothing was sent. Add --apply to write them.');
        return;
    }
    await apply(converted.map((c) => c.article));
}

main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
});
