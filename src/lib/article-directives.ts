// Component tags in article bodies (#203), without MDX: Markdown directives
// (`remark-directive`), each mapped to one of a fixed set of components.
//
//   :::note[Optional title]       a callout; `warning` too
//   Some **Markdown**.
//   :::
//
//   ::book{id=82}                 a card for a library entry; `movie`, `game`
//
// The plugin turns a known directive into an element the sanitize schema
// allows and `ArticleBody` renders through `components`. Anything else, an
// unknown name, a known name used the wrong way, or a card without a valid
// id, goes back to its source text, so a typo shows up on the page instead of
// vanishing and nothing in a body runs as code.
//
// Pure: the article page and the editor's client-side preview both use it.

import type { Paragraph, Root, RootContent, Text } from 'mdast';
import type { ContainerDirective, LeafDirective } from 'mdast-util-directive';
import remarkDirective from 'remark-directive';
import remarkParse from 'remark-parse';
import { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';

export const CALLOUTS = ['note', 'warning'] as const;
export type CalloutKind = (typeof CALLOUTS)[number];

/** A card's directive name → the library page its entry lives under. */
export const LIBRARY_PATHS = {
    book: '/books',
    movie: '/movies',
    game: '/games',
} as const;
export type LibraryKind = keyof typeof LIBRARY_PATHS;
const LIBRARY_KINDS = Object.keys(LIBRARY_PATHS) as LibraryKind[];

export type LibraryRef = { kind: LibraryKind; id: number };

/** What a card shows, looked up by the page before it renders the body. */
export type LibraryEntry = LibraryRef & {
    title: string;
    href: string;
    /** Authors or platform, and the year, when known. */
    detail: string | null;
    /** Out of 10, as the library stores it. */
    rating: number | null;
};

/**
 * Cards' entries by `libraryKey`. A key without an entry is one the library
 * doesn't have (or couldn't be read): the card renders nothing.
 */
export type LibraryEntries = Readonly<Record<string, LibraryEntry>>;

export const libraryKey = (ref: LibraryRef): string => `${ref.kind}:${ref.id}`;

export const libraryHref = (ref: LibraryRef): string =>
    `${LIBRARY_PATHS[ref.kind]}/${ref.id}`;

const POSITIVE_ID = /^[1-9]\d{0,8}$/u;

const isOneOf = <T extends string>(
    values: readonly T[],
    name: string,
): name is T => (values as readonly string[]).includes(name);

/** A card's reference, when the directive is a well-formed one. */
function libraryRefOf(node: LeafDirective): LibraryRef | null {
    if (!isOneOf(LIBRARY_KINDS, node.name)) return null;
    const id = node.attributes?.id;
    if (typeof id !== 'string' || !POSITIVE_ID.test(id)) return null;
    return { kind: node.name, id: Number(id) };
}

type Directive = Extract<
    RootContent,
    { type: 'containerDirective' | 'leafDirective' | 'textDirective' }
>;

function isDirective(node: { type: string }): node is Directive {
    return (
        node.type === 'containerDirective' ||
        node.type === 'leafDirective' ||
        node.type === 'textDirective'
    );
}

/** The text under a node, for a callout's title. */
function plainText(node: { children?: unknown[]; value?: unknown }): string {
    if (typeof node.value === 'string') return node.value;
    return (node.children ?? [])
        .map((child) => plainText(child as typeof node))
        .join('');
}

/** A container's `[label]`, which remark-directive parses as its first child. */
function takeLabel(node: ContainerDirective): string | null {
    const first = node.children[0];
    if (first?.type !== 'paragraph' || !first.data?.directiveLabel) return null;
    node.children.shift();
    const label = plainText(first).trim();
    return label === '' ? null : label;
}

/** The directive exactly as written, as a text or paragraph node. */
function sourceOf(node: Directive, source: string): Text | Paragraph {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    const value =
        start !== undefined && end !== undefined
            ? source.slice(start, end)
            : `:${node.name}`;
    const text: Text = { type: 'text', value };
    return node.type === 'textDirective'
        ? text
        : { type: 'paragraph', children: [text] };
}

/**
 * The remark plugin. Use after `remark-directive`, so the directives are
 * parsed, and with `articleSanitizeSchema`, so the elements it makes survive.
 */
export function remarkArticleDirectives() {
    return (tree: Root, file: { value?: unknown }) => {
        const source = String(file.value ?? '');
        visit(tree, (node, index, parent) => {
            if (!isDirective(node) || !parent || index === undefined) return;

            if (
                node.type === 'containerDirective' &&
                isOneOf(CALLOUTS, node.name)
            ) {
                const title = takeLabel(node);
                node.data = {
                    hName: 'aside',
                    hProperties: {
                        dataCallout: node.name,
                        ...(title ? { dataTitle: title } : {}),
                    },
                };
                return; // its children may hold cards
            }

            const ref =
                node.type === 'leafDirective' ? libraryRefOf(node) : null;
            if (ref) {
                node.data = {
                    hName: 'div',
                    hProperties: {
                        dataLibrary: ref.kind,
                        dataId: String(ref.id),
                    },
                    // The card draws its own content; a `[label]` is ignored.
                    hChildren: [],
                };
                return SKIP;
            }

            parent.children[index] = sourceOf(node, source) as never;
            return SKIP;
        });
    };
}

/** The plugins `ArticleBody` adds after `remark-gfm`, in order. */
export const articleRemarkPlugins = [
    remarkDirective,
    remarkArticleDirectives,
] as const;

/**
 * GitHub's sanitize schema plus exactly the elements and attributes the
 * plugin makes. Raw HTML never reaches it (there's no `rehype-raw`), so these
 * attributes only ever come from well-formed directives.
 */
export const articleSanitizeSchema: SanitizeSchema = {
    ...defaultSchema,
    tagNames: [...(defaultSchema.tagNames ?? []), 'aside'],
    attributes: {
        ...defaultSchema.attributes,
        aside: [['dataCallout', ...CALLOUTS], 'dataTitle'],
        div: [
            ...(defaultSchema.attributes?.div ?? []),
            ['dataLibrary', ...LIBRARY_KINDS],
            ['dataId', POSITIVE_ID],
        ],
    },
};

/** At most this many cards are looked up for one article. */
export const MAX_LIBRARY_CARDS = 24;

/**
 * The library entries a body's cards refer to, deduplicated, in order of
 * first appearance: what the page looks up before rendering. Parsed with the
 * same directive syntax the body is rendered with.
 */
export function collectLibraryRefs(markdown: string): LibraryRef[] {
    const tree = unified()
        .use(remarkParse)
        .use(remarkDirective)
        .parse(markdown);
    const refs = new Map<string, LibraryRef>();
    visit(tree, 'leafDirective', (node: LeafDirective) => {
        const ref = libraryRefOf(node);
        if (ref && refs.size < MAX_LIBRARY_CARDS) {
            refs.set(libraryKey(ref), ref);
        }
    });
    return [...refs.values()];
}
