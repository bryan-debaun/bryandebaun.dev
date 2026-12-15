/**
 * Obsidian note → article (#10). Pure: no file system, no network, so the
 * conversion can be tested on strings and the CLI (`import.ts`) stays thin.
 *
 * Only a note whose frontmatter says `publish: true` becomes an article. A
 * vault is private by default, and a note has to opt in to leave it.
 *
 * Obsidian's Markdown is CommonMark plus a few extensions. Those the site's
 * article dialect (`src/lib/article-directives.ts`) can say are translated;
 * the rest are dropped with a warning, never passed through as raw syntax:
 *
 * | Obsidian | Article |
 * | --- | --- |
 * | `%% comment %%` | removed: comments are private by design |
 * | `[[Note]]`, `[[Note\|text]]`, `[[Note#Heading]]` | a link to `/writing/<slug>` when that note is published too, else its text |
 * | `> [!note] Title` callouts | `:::note[Title]` (warning-like types → `:::warning`) |
 * | `==highlight==` | the text, unmarked |
 * | `![[embed]]` | dropped (attachments aren't uploaded yet) |
 * | `` ```dataview `` blocks | dropped (they're queries, not content) |
 *
 * Fenced and inline code are left exactly as written.
 */
import { parse as parseYaml } from 'yaml';

export type Note = {
    /** Path inside the vault, with `/` separators: `Writing/My note.md`. */
    path: string;
    content: string;
};

export type ArticleDraft = {
    slug: string;
    title: string;
    summary?: string;
    tags: string[];
    body: string;
    /** The note this came from, for messages. */
    source: string;
};

export type Converted = { article: ArticleDraft; warnings: string[] };

export type Frontmatter = Record<string, unknown>;

/** Split `---` YAML frontmatter from the body. Bad YAML counts as none. */
export function splitFrontmatter(content: string): {
    data: Frontmatter;
    body: string;
    error?: string;
} {
    const text = content.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
    if (!match) return { data: {}, body: text };
    try {
        const parsed: unknown = parseYaml(match[1]);
        const data =
            parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                ? (parsed as Frontmatter)
                : {};
        return { data, body: text.slice(match[0].length) };
    } catch (e) {
        return {
            data: {},
            body: text.slice(match[0].length),
            error: e instanceof Error ? e.message : String(e),
        };
    }
}

/** A note's name as `[[links]]` use it: the file name without `.md`. */
export function noteName(path: string): string {
    const file = path.split('/').pop() ?? path;
    return file.replace(/\.md$/i, '');
}

/** Lowercase, ASCII, hyphenated: `Thoughts on Café Culture` → `thoughts-on-cafe-culture`. */
export function slugify(text: string): string {
    return text
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function isPublished(data: Frontmatter): boolean {
    return data.publish === true;
}

function stringField(data: Frontmatter, key: string): string | undefined {
    const value = data[key];
    return typeof value === 'string' && value.trim() !== ''
        ? value.trim()
        : undefined;
}

/** `tags: [a, b]`, `tags: a, b` or `tags: "#a"`; Obsidian's `#` dropped. */
function tagsOf(data: Frontmatter): string[] {
    const raw = data.tags ?? data.tag;
    const list = Array.isArray(raw)
        ? raw
        : typeof raw === 'string'
          ? raw.split(/[,\s]+/)
          : [];
    return [
        ...new Set(
            list
                .filter((t): t is string => typeof t === 'string')
                .map((t) => t.trim().replace(/^#/, ''))
                .filter(Boolean),
        ),
    ];
}

/** The slug a published note will have: `slug:` if set, else its title's. */
export function slugOf(note: Note, data: Frontmatter): string {
    return slugify(stringField(data, 'slug') ?? titleOf(note, data));
}

function titleOf(note: Note, data: Frontmatter): string {
    return stringField(data, 'title') ?? noteName(note.path);
}

const WARNING_CALLOUTS = new Set([
    'warning',
    'caution',
    'attention',
    'danger',
    'error',
    'bug',
    'failure',
    'fail',
    'missing',
]);

/** Text outside fenced code blocks, transformed; the blocks kept verbatim. */
function outsideFences(body: string, transform: (text: string) => string) {
    return body
        .split(/(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)[ \t]*$)/m)
        .map((piece, i) => (i % 2 === 1 ? piece : transform(piece)))
        .join('');
}

/** Text outside fenced and inline code, transformed. */
function outsideCode(body: string, transform: (text: string) => string) {
    return outsideFences(body, (prose) =>
        prose
            .split(/(`+[^`\n]*`+)/)
            .map((part, j) => (j % 2 === 1 ? part : transform(part)))
            .join(''),
    );
}

type LinkTarget = { slug: string };

function convertCallouts(body: string): string {
    const lines = body.split('\n');
    const out: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const head = /^>\s*\[!([A-Za-z-]+)\][+-]?\s*(.*)$/.exec(lines[i]);
        if (!head) {
            out.push(lines[i]);
            continue;
        }
        const type = WARNING_CALLOUTS.has(head[1].toLowerCase())
            ? 'warning'
            : 'note';
        const title = head[2].trim();
        const inner: string[] = [];
        while (i + 1 < lines.length && /^>/.test(lines[i + 1])) {
            inner.push(lines[++i].replace(/^>\s?/, ''));
        }
        out.push(title ? `:::${type}[${title}]` : `:::${type}`);
        out.push(...inner);
        out.push(':::');
    }
    return out.join('\n');
}

/**
 * Convert a note. `links` maps the name of every note being published to
 * its slug, so `[[links]]` between published notes survive as links.
 */
export function convertNote(
    note: Note,
    links: ReadonlyMap<string, LinkTarget>,
): Converted {
    const warnings: string[] = [];
    const { data, body: raw, error } = splitFrontmatter(note.content);
    if (error) warnings.push(`frontmatter is not valid YAML (${error})`);

    const title = titleOf(note, data);
    const slug = slugOf(note, data);

    // Dataview and other query blocks: content generated from the vault.
    let body = raw.replace(
        /^```(dataview|dataviewjs|query)[^\n]*\n[\s\S]*?^```[ \t]*$\n?/gm,
        (_m, kind: string) => {
            warnings.push(`dropped a ${kind} block`);
            return '';
        },
    );

    body = outsideCode(body, (text) =>
        text
            // Comments are the author's private notes: never published.
            .replace(/%%[\s\S]*?%%/g, '')
            // Embeds (images, other notes): nothing hosts them yet.
            .replace(/!\[\[([^\]]+)\]\]/g, (_m, target: string) => {
                warnings.push(`dropped embed ![[${target}]]`);
                return '';
            })
            .replace(/\[\[([^\]|#]*)(#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (
                _m,
                target: string,
                heading: string | undefined,
                alias: string | undefined,
            ) => {
                // In a table, Obsidian escapes the alias pipe: `[[Note\|text]]`.
                const name = target.replace(/\\$/, '').trim();
                const text =
                    alias?.trim() || name || heading?.slice(1).trim() || '';
                const linked = name ? links.get(name) : undefined;
                if (linked) {
                    const anchor = heading
                        ? `#${slugify(heading.slice(1))}`
                        : '';
                    return `[${text}](/writing/${linked.slug}${anchor})`;
                }
                if (name) {
                    warnings.push(`[[${name}]] is not published: kept as text`);
                }
                return text;
            })
            .replace(/==([^=\n]+)==/g, '$1'),
    );

    body = outsideFences(body, convertCallouts);

    // The site strips one leading `# H1` (the page shows the title), and the
    // articles written in the admin editor start with one: match them.
    body = body.replace(/^\s+/, '');
    if (!/^# /.test(body)) body = `# ${title}\n\n${body}`;
    body = `${body.replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;

    const summary =
        stringField(data, 'summary') ?? stringField(data, 'description');

    return {
        article: {
            slug,
            title,
            ...(summary ? { summary } : {}),
            tags: tagsOf(data),
            body,
            source: note.path,
        },
        warnings,
    };
}

/**
 * Every note that opts in, converted. Two notes with one slug are an error
 * (the second would overwrite the first), reported rather than guessed at.
 */
export function convertVault(notes: Note[]): {
    converted: Converted[];
    skipped: number;
    errors: string[];
} {
    const published = notes
        .map((note) => ({ note, data: splitFrontmatter(note.content).data }))
        .filter(({ data }) => isPublished(data));

    const links = new Map<string, LinkTarget>();
    const bySlug = new Map<string, string>();
    const errors: string[] = [];
    for (const { note, data } of published) {
        const slug = slugOf(note, data);
        if (!slug) {
            errors.push(`${note.path}: no title to make a slug from`);
            continue;
        }
        const clash = bySlug.get(slug);
        if (clash) {
            errors.push(`${note.path}: slug "${slug}" is taken by ${clash}`);
            continue;
        }
        bySlug.set(slug, note.path);
        links.set(noteName(note.path), { slug });
    }

    const converted = published
        .filter(({ note }) => links.has(noteName(note.path)))
        .map(({ note }) => convertNote(note, links));
    return { converted, skipped: notes.length - published.length, errors };
}
