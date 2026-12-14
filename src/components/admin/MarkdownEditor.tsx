'use client';

// The article body's visual editor (#202, ADR 0008): MDXEditor, writing the
// same Markdown the public page renders. Loaded client-side only, from
// `ArticleEditor` through `next/dynamic`.

import '@mdxeditor/editor/style.css';
import {
    BlockTypeSelect,
    BoldItalicUnderlineToggles,
    ButtonWithTooltip,
    CodeToggle,
    CreateLink,
    type DirectiveDescriptor,
    type DirectiveEditorProps,
    GenericDirectiveEditor,
    InsertCodeBlock,
    InsertTable,
    InsertThematicBreak,
    insertDirective$,
    ListsToggle,
    MDXEditor,
    type MDXEditorMethods,
    NestedLexicalEditor,
    Separator,
    UndoRedo,
    codeBlockPlugin,
    codeMirrorPlugin,
    directivesPlugin,
    headingsPlugin,
    imagePlugin,
    linkDialogPlugin,
    linkPlugin,
    listsPlugin,
    markdownShortcutPlugin,
    quotePlugin,
    tablePlugin,
    thematicBreakPlugin,
    toolbarPlugin,
    useMdastNodeUpdater,
    usePublisher,
} from '@mdxeditor/editor';
import type { Paragraph, RootContent } from 'mdast';
import type { ContainerDirective, LeafDirective } from 'mdast-util-directive';
import { type Ref, useMemo } from 'react';
import {
    CALLOUTS,
    type CalloutKind,
    LIBRARY_PATHS,
    type LibraryKind,
} from '@/lib/article-directives';
import {
    EDITOR_MARKDOWN_OPTIONS,
    editorTranslation,
    withTrailingNewline,
} from '@/lib/markdown-editor';
import { useTheme } from '@/lib/use-theme';

const LIBRARY_KINDS = Object.keys(LIBRARY_PATHS) as LibraryKind[];
const NOUN: Record<LibraryKind, string> = {
    book: 'Book',
    movie: 'Movie',
    game: 'Game',
};
const CALLOUT_TITLE: Record<CalloutKind, string> = {
    note: 'Note',
    warning: 'Warning',
};

const isOneOf = <T extends string>(values: readonly T[], v: string): v is T =>
    (values as readonly string[]).includes(v);

// -- Callouts (#203) ---------------------------------------------------------

const isLabel = (node: RootContent): node is Paragraph =>
    node.type === 'paragraph' && Boolean(node.data?.directiveLabel);

const textOf = (node: Paragraph): string =>
    node.children.map((c) => ('value' in c ? c.value : '')).join('');

/** The `[title]` remark-directive keeps as the container's first child. */
function labelNode(title: string): Paragraph[] {
    return title.trim() === ''
        ? []
        : [
              {
                  type: 'paragraph',
                  data: { directiveLabel: true },
                  children: [{ type: 'text', value: title }],
              },
          ];
}

/**
 * `:::note` / `:::warning` as an editable block: its kind, its title (the
 * directive's `[label]`), and its content in a nested editor. The label is
 * kept out of the nested editor and put back on every update, so editing
 * the content never turns the title into a paragraph.
 */
function CalloutEditor({
    mdastNode,
}: DirectiveEditorProps<ContainerDirective>) {
    const update = useMdastNodeUpdater<ContainerDirective>();
    const kind = isOneOf(CALLOUTS, mdastNode.name) ? mdastNode.name : 'note';
    const label = mdastNode.children.find(isLabel);
    const content = mdastNode.children.filter((c) => !isLabel(c));
    return (
        <div
            data-callout-block={kind}
            className={`my-4 rounded-md border-l-4 px-4 py-3 ${
                kind === 'warning'
                    ? 'border-foreground bg-surface-muted'
                    : 'border-accent bg-accent-subtle'
            }`}
        >
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <select
                    aria-label="Callout kind"
                    className="form-input min-h-0 w-auto py-0.5 text-xs"
                    value={kind}
                    onChange={(e) => update({ name: e.target.value })}
                >
                    {CALLOUTS.map((k) => (
                        <option key={k} value={k}>
                            {CALLOUT_TITLE[k]}
                        </option>
                    ))}
                </select>
                <input
                    aria-label="Callout title"
                    className="form-input min-h-0 flex-1 py-0.5 text-xs font-semibold uppercase tracking-wide"
                    placeholder={CALLOUT_TITLE[kind]}
                    value={label ? textOf(label) : ''}
                    onChange={(e) =>
                        update({
                            children: [
                                ...labelNode(e.target.value),
                                ...content,
                            ] as ContainerDirective['children'],
                        })
                    }
                />
            </div>
            <NestedLexicalEditor<ContainerDirective>
                block
                getContent={(node) => node.children.filter((c) => !isLabel(c))}
                getUpdatedMdastNode={(node, children) => ({
                    ...node,
                    children: [
                        ...node.children.filter(isLabel),
                        ...children,
                    ] as ContainerDirective['children'],
                })}
            />
        </div>
    );
}

// -- Library cards (#203) ----------------------------------------------------

const VALID_ID = /^[1-9]\d{0,8}$/u;

/**
 * `::book{id=82}` (and `movie`, `game`) as a block: its kind and id, and
 * what the published page will show. The editor has no server reads, so
 * like the old preview it says which entry rather than showing it.
 */
function LibraryCardEditor({ mdastNode }: DirectiveEditorProps<LeafDirective>) {
    const update = useMdastNodeUpdater<LeafDirective>();
    const kind = isOneOf(LIBRARY_KINDS, mdastNode.name)
        ? mdastNode.name
        : 'book';
    const id = mdastNode.attributes?.id ?? '';
    const valid = VALID_ID.test(id);
    return (
        <div
            data-library-block={kind}
            className="card-glow my-4 flex flex-wrap items-center gap-3 p-3 text-sm"
        >
            <select
                aria-label="Card kind"
                className="form-input min-h-0 w-auto py-0.5 text-xs"
                value={kind}
                onChange={(e) => update({ name: e.target.value })}
            >
                {LIBRARY_KINDS.map((k) => (
                    <option key={k} value={k}>
                        {NOUN[k]}
                    </option>
                ))}
            </select>
            <input
                aria-label="Library id"
                inputMode="numeric"
                className="form-input min-h-0 w-24 py-0.5 text-xs"
                placeholder="id"
                value={id}
                onChange={(e) =>
                    update({
                        attributes: {
                            ...mdastNode.attributes,
                            id: e.target.value.trim(),
                        },
                    })
                }
            />
            <span className={valid ? 'text-muted-foreground' : 'text-red-600'}>
                {valid
                    ? `Shows ${NOUN[kind]} #${id} from the library on the published page.`
                    : 'Needs the number from the entry’s URL, e.g. 82 for /books/82.'}
            </span>
        </div>
    );
}

const directiveDescriptors: DirectiveDescriptor[] = [
    {
        name: 'callout',
        type: 'containerDirective',
        testNode: (node) =>
            node.type === 'containerDirective' && isOneOf(CALLOUTS, node.name),
        attributes: [],
        hasChildren: true,
        Editor: CalloutEditor as DirectiveDescriptor['Editor'],
    },
    {
        name: 'library-card',
        type: 'leafDirective',
        testNode: (node) =>
            node.type === 'leafDirective' && isOneOf(LIBRARY_KINDS, node.name),
        attributes: ['id'],
        hasChildren: false,
        Editor: LibraryCardEditor as DirectiveDescriptor['Editor'],
    },
    // Anything else a body contains (the page shows it as its source text):
    // kept as-is and editable as a generic directive rather than refused.
    {
        name: 'other',
        testNode: () => true,
        attributes: [],
        hasChildren: true,
        Editor: GenericDirectiveEditor,
    },
];

function InsertComponents() {
    const insertDirective = usePublisher(insertDirective$);
    return (
        <>
            <ButtonWithTooltip
                title="Insert a callout"
                onClick={() =>
                    insertDirective({
                        type: 'containerDirective',
                        name: 'note',
                    })
                }
            >
                <span className="px-1 text-xs">Callout</span>
            </ButtonWithTooltip>
            <ButtonWithTooltip
                title="Insert a library card"
                onClick={() =>
                    insertDirective({
                        type: 'leafDirective',
                        name: 'book',
                        attributes: { id: '' },
                    })
                }
            >
                <span className="px-1 text-xs">Card</span>
            </ButtonWithTooltip>
        </>
    );
}

export interface MarkdownEditorProps {
    markdown: string;
    /** Called on a user's edit, never for the load-time normalization. */
    onChange: (markdown: string) => void;
    /** The body has Markdown the visual editor can't represent. */
    onParseError: (message: string) => void;
    /** Called as the editor loses focus, while its selection is still there. */
    onBlur?: () => void;
    /** Uploads a pasted or dropped image; resolves to its URL. */
    uploadImage: (file: File) => Promise<string>;
    editorRef: Ref<MDXEditorMethods>;
}

export default function MarkdownEditor({
    markdown,
    onChange,
    onParseError,
    onBlur,
    uploadImage,
    editorRef,
}: MarkdownEditorProps) {
    const { isDark } = useTheme();
    const plugins = useMemo(
        () => [
            headingsPlugin(),
            listsPlugin(),
            quotePlugin(),
            thematicBreakPlugin(),
            linkPlugin(),
            linkDialogPlugin(),
            imagePlugin({ imageUploadHandler: uploadImage }),
            tablePlugin(),
            codeBlockPlugin({ defaultCodeBlockLanguage: '' }),
            codeMirrorPlugin({
                codeBlockLanguages: {
                    '': 'Plain text',
                    ts: 'TypeScript',
                    tsx: 'TSX',
                    js: 'JavaScript',
                    json: 'JSON',
                    bash: 'Shell',
                    css: 'CSS',
                    md: 'Markdown',
                    py: 'Python',
                },
            }),
            directivesPlugin({ directiveDescriptors }),
            markdownShortcutPlugin(),
            toolbarPlugin({
                toolbarContents: () => (
                    <>
                        <UndoRedo />
                        <Separator />
                        <BlockTypeSelect />
                        <BoldItalicUnderlineToggles
                            options={['Bold', 'Italic']}
                        />
                        <CodeToggle />
                        <CreateLink />
                        <Separator />
                        <ListsToggle />
                        <InsertTable />
                        <InsertThematicBreak />
                        <InsertCodeBlock />
                        <Separator />
                        <InsertComponents />
                    </>
                ),
            }),
        ],
        [uploadImage],
    );

    // The frame is on a wrapper: MDXEditor copies `className` onto the
    // popup container it adds to <body>, which shouldn't get a border.
    return (
        <div className="rounded-lg border border-border bg-surface">
            <MDXEditor
                ref={editorRef}
                markdown={markdown}
                plugins={plugins}
                className={`article-editor ${isDark ? 'dark-theme' : ''}`}
                contentEditableClassName="prose max-w-none min-h-[24rem] px-4 py-3"
                toMarkdownOptions={EDITOR_MARKDOWN_OPTIONS}
                suppressHtmlProcessing
                translation={editorTranslation}
                onChange={(next, initialMarkdownNormalize) => {
                    // Loading isn't an edit: an article opened and saved without
                    // a change keeps its exact bytes.
                    if (initialMarkdownNormalize) return;
                    onChange(withTrailingNewline(next));
                }}
                onError={({ error }) => onParseError(error)}
                onBlur={() => onBlur?.()}
            />
        </div>
    );
}
