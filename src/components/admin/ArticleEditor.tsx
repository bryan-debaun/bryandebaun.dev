'use client';

import React, { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { MDXEditorMethods } from '@mdxeditor/editor';
import type { Article } from '@bryandebaun/mcp-client';
import { ArticleStatus } from '@bryandebaun/mcp-client';
import SuggestControl, {
    textareaSelection,
    type SelectionReader,
} from '@/components/admin/SuggestControl';
import { locateSelection } from '@/lib/markdown-editor';
import { useAdminArticles } from '@/lib/hooks/useAdminArticles';
import { ArticleFieldError } from '@/lib/repositories/articlesRepository';
import { slugify } from '@/lib/slug';
import {
    emptyArticleForm,
    formFromArticle,
    toCreateRequest,
    toUpdateRequest,
    validateArticleForm,
    type ArticleFormValues,
} from '@/lib/article-editor';

/**
 * The visual editor touches `window` as it loads, so it only ever renders in
 * the browser (ADR 0008).
 */
const MarkdownEditor = dynamic(
    () => import('@/components/admin/MarkdownEditor'),
    {
        ssr: false,
        loading: () => (
            <p className="mt-1 rounded-lg border border-border px-4 py-3 text-sm text-muted-foreground">
                Loading the editor…
            </p>
        ),
    },
);

type BodyMode = 'visual' | 'source';

const UNSUPPORTED_TYPE =
    'Unsupported image type. Use PNG, JPEG, WebP, GIF, AVIF, or SVG.';

/** POST a form to the upload route; the stored image's URL, or an error. */
async function postUpload(formData: FormData): Promise<string> {
    const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
        throw new Error(json.error ?? 'Failed to upload image.');
    }
    return json.url;
}

type Props = {
    mode: 'create' | 'edit';
    /** The existing article when editing. Undefined for the create flow. */
    article?: Article;
};

type FieldErrors = Partial<Record<'title' | 'slug' | 'body', string>>;

function normalise(s: string) {
    return s.trim().toLowerCase();
}

/** Allowed image MIME types for upload (mirrors the server allowlist). */
const ACCEPTED_IMAGE_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/svg+xml',
]);

/**
 * Derive a human-readable alt text from an uploaded filename: drop the
 * extension and any directory parts, then turn separators into spaces.
 */
function altFromFilename(filename: string): string {
    const base = filename.split(/[\\/]/).pop() ?? filename;
    const noExt = base.replace(/\.[^.]+$/, '');
    return noExt.replace(/[-_]+/g, ' ').trim();
}

/** Split a filename into its lower-cased extension and the basename sans it. */
function splitName(filename: string): { base: string; ext: string } {
    const name = filename.split(/[\\/]/).pop() ?? filename;
    const dot = name.lastIndexOf('.');
    if (dot <= 0) return { base: name, ext: '' };
    return { base: name.slice(0, dot), ext: name.slice(dot + 1).toLowerCase() };
}

type ThemedPair = { light: File; dark: File };

/**
 * Partition selected files into themed light/dark pairs and unpaired singles.
 *
 * A pair is a `_dark`-suffixed file (case-insensitive on the suffix) matched to
 * a sibling with the SAME basename sans `_dark` and the SAME extension — e.g.
 * `foo.svg` + `foo_dark.svg`. A `_dark` file with no light sibling falls back
 * to being uploaded as a single image.
 */
function partitionPairs(files: File[]): {
    pairs: ThemedPair[];
    singles: File[];
} {
    const byKey = new Map<string, File>();
    for (const file of files) {
        const { base, ext } = splitName(file.name);
        byKey.set(`${base.toLowerCase()}.${ext}`, file);
    }

    const pairs: ThemedPair[] = [];
    const used = new Set<File>();

    for (const file of files) {
        if (used.has(file)) continue;
        const { base, ext } = splitName(file.name);
        if (!/_dark$/iu.test(base)) continue;

        const lightBase = base.slice(0, base.length - '_dark'.length);
        const light = byKey.get(`${lightBase.toLowerCase()}.${ext}`);
        if (light && light !== file && !used.has(light)) {
            pairs.push({ light, dark: file });
            used.add(light);
            used.add(file);
        }
    }

    const singles = files.filter((f) => !used.has(f));
    return { pairs, singles };
}

/**
 * Background for the writing assistant: the title, plus the body when the
 * summary is being written (a summary of what, otherwise?).
 */
function articleContext(
    values: ArticleFormValues,
    includeBody: boolean,
): string | undefined {
    const parts: string[] = [];
    if (values.title.trim())
        parts.push(`Article title: ${values.title.trim()}`);
    if (includeBody && values.body.trim()) {
        parts.push(`Article body (Markdown):\n${values.body}`);
    }
    return parts.length > 0 ? parts.join('\n\n') : undefined;
}

/**
 * Shared admin article editor: the form fields, then the body at full width
 * in a visual editor that reads and writes Markdown (#202), with a toggle to
 * the Markdown source.
 */
export default function ArticleEditor({ mode, article }: Props) {
    const router = useRouter();
    const { createMutation, updateMutation } = useAdminArticles();

    const [values, setValues] = useState<ArticleFormValues>(() =>
        article ? formFromArticle(article) : emptyArticleForm(),
    );
    // For create: keep the slug synced to the title until the user edits it.
    const [slugDirty, setSlugDirty] = useState(mode === 'edit');
    const [tagInput, setTagInput] = useState('');
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const tagInputRef = useRef<HTMLInputElement>(null);
    const bodyRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [bodyMode, setBodyMode] = useState<BodyMode>('visual');
    // Why the visual editor gave up on this body, if it did.
    const [parseError, setParseError] = useState<string | null>(null);
    // Bumped to remount the visual editor on the current body.
    const [editorKey, setEditorKey] = useState(0);
    const editorRef = useRef<MDXEditorMethods>(null);
    // The visual editor's selection, as Markdown, when it last lost focus.
    const visualSelection = useRef<string | null>(null);

    const isSaving = createMutation.isPending || updateMutation.isPending;
    const currentStatus = article?.status ?? ArticleStatus.Draft;
    const isPublished = currentStatus === ArticleStatus.Published;

    const setField = <K extends keyof ArticleFormValues>(
        key: K,
        value: ArticleFormValues[K],
    ) => {
        setValues((prev) => ({ ...prev, [key]: value }));
    };

    const handleTitleChange = (title: string) => {
        setValues((prev) => ({
            ...prev,
            title,
            slug: slugDirty ? prev.slug : slugify(title),
        }));
    };

    const handleSlugChange = (slug: string) => {
        setSlugDirty(true);
        setField('slug', slug);
    };

    function commitTag(raw: string) {
        const tag = raw.trim();
        if (!tag) return;
        if (values.tags.some((t) => normalise(t) === normalise(tag))) {
            setTagInput('');
            return;
        }
        setValues((prev) => ({ ...prev, tags: [...prev.tags, tag] }));
        setTagInput('');
        tagInputRef.current?.focus();
    }

    function removeTag(index: number) {
        setValues((prev) => ({
            ...prev,
            tags: prev.tags.filter((_, i) => i !== index),
        }));
    }

    /**
     * Insert a Markdown image at the cursor: through the visual editor, or at
     * the textarea's caret (appended on a line of its own when the caret is
     * unknown), refocusing the textarea after the inserted snippet.
     */
    function insertImageMarkdown(url: string, alt: string) {
        const snippet = `![${alt}](${url})`;
        if (bodyMode === 'visual' && editorRef.current) {
            // Focus first: the editor reports the change only when focused.
            editorRef.current.focus();
            editorRef.current.insertMarkdown(snippet);
            return;
        }
        const textarea = bodyRef.current;

        setValues((prev) => {
            const body = prev.body;
            const hasSelection =
                textarea !== null &&
                typeof textarea.selectionStart === 'number' &&
                typeof textarea.selectionEnd === 'number';

            if (!hasSelection) {
                const prefix =
                    body.length > 0 && !body.endsWith('\n') ? '\n' : '';
                const nextBody = `${body}${prefix}${snippet}\n`;
                return { ...prev, body: nextBody };
            }

            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            const nextBody = body.slice(0, start) + snippet + body.slice(end);

            // Restore focus + caret after React commits the new value.
            const caret = start + snippet.length;
            requestAnimationFrame(() => {
                textarea.focus();
                textarea.setSelectionRange(caret, caret);
            });

            return { ...prev, body: nextBody };
        });
    }

    async function uploadImage(file: File) {
        if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
            setUploadError(UNSUPPORTED_TYPE);
            return;
        }

        const formData = new FormData();
        formData.append('file', file);
        try {
            const url = await postUpload(formData);
            insertImageMarkdown(url, altFromFilename(file.name));
        } catch (err) {
            setUploadError((err as Error).message);
        }
    }

    /**
     * The visual editor's handler for a pasted or dropped image: it inserts
     * the URL this resolves to. Stable, because the editor's plugins are
     * built from it.
     */
    const uploadForEditor = useCallback(async (file: File) => {
        setUploadError(null);
        if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
            setUploadError(UNSUPPORTED_TYPE);
            throw new Error(UNSUPPORTED_TYPE);
        }
        const formData = new FormData();
        formData.append('file', file);
        try {
            return await postUpload(formData);
        } catch (err) {
            setUploadError((err as Error).message);
            throw err;
        }
    }, []);

    /**
     * Upload a themed light/dark pair in one request. On success, insert a
     * single `#themed`-marked image (alt from the LIGHT filename) so the
     * renderer derives + CSS-swaps the dark sibling.
     */
    async function uploadPair(light: File, dark: File) {
        if (
            !ACCEPTED_IMAGE_TYPES.has(light.type) ||
            !ACCEPTED_IMAGE_TYPES.has(dark.type)
        ) {
            setUploadError(UNSUPPORTED_TYPE);
            return;
        }

        const formData = new FormData();
        formData.append('file', light);
        formData.append('dark', dark);
        try {
            const url = await postUpload(formData);
            insertImageMarkdown(`${url}#themed`, altFromFilename(light.name));
        } catch (err) {
            setUploadError((err as Error).message);
        }
    }

    /**
     * Process a selection sequentially: detected light/dark pairs upload as one
     * themed image each, remaining images as singles. Sequential awaits keep
     * the inserted snippets in selection order at the caret.
     */
    async function processFiles(files: File[]) {
        const images = files.filter((f) => f.type.startsWith('image/'));
        if (images.length === 0) return;

        const { pairs, singles } = partitionPairs(images);

        setUploadError(null);
        setIsUploading(true);
        try {
            for (const pair of pairs) {
                await uploadPair(pair.light, pair.dark);
            }
            for (const single of singles) {
                await uploadImage(single);
            }
        } catch {
            setUploadError('Failed to upload image. Please try again.');
        } finally {
            setIsUploading(false);
        }
    }

    function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const files = Array.from(e.target.files ?? []);
        // Reset so selecting the same file(s) again re-triggers change.
        e.target.value = '';
        if (files.length > 0) void processFiles(files);
    }

    function handleBodyDrop(e: React.DragEvent<HTMLTextAreaElement>) {
        const files = Array.from(e.dataTransfer.files).filter((f) =>
            f.type.startsWith('image/'),
        );
        if (files.length > 0) {
            e.preventDefault();
            void processFiles(files);
        }
    }

    function handleBodyPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
        const item = Array.from(e.clipboardData.items).find((i) =>
            i.type.startsWith('image/'),
        );
        const file = item?.getAsFile();
        if (file) {
            e.preventDefault();
            void uploadImage(file);
        }
    }

    function showSource() {
        setBodyMode('source');
    }

    function showVisual() {
        setParseError(null);
        visualSelection.current = null;
        setEditorKey((k) => k + 1);
        setBodyMode('visual');
    }

    /** The visual editor couldn't read the body: edit the source instead. */
    function handleParseError(message: string) {
        setParseError(message);
        setBodyMode('source');
    }

    /**
     * The passage the assistant should work on. In the visual editor that's
     * the selection it last had, found in the Markdown by its text.
     */
    const bodySelection: SelectionReader =
        bodyMode === 'source'
            ? () => textareaSelection(bodyRef.current)
            : () => {
                  const selected = visualSelection.current;
                  if (!selected?.trim()) return null;
                  return locateSelection(values.body, selected) ?? 'unmatched';
              };

    function acceptBodySuggestion(next: string) {
        setField('body', next);
        // The editor doesn't report its own setMarkdown, so the body is set
        // above as well.
        if (bodyMode === 'visual') editorRef.current?.setMarkdown(next);
    }

    function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commitTag(tagInput);
        }
        if (
            e.key === 'Backspace' &&
            tagInput === '' &&
            values.tags.length > 0
        ) {
            removeTag(values.tags.length - 1);
        }
    }

    async function save(targetStatus: ArticleStatus) {
        setFormError(null);
        setFieldErrors({});

        // Commit any in-progress tag input before validating/submitting.
        const pendingTag = tagInput.trim();
        const submitValues: ArticleFormValues = pendingTag
            ? {
                  ...values,
                  tags: values.tags.some(
                      (t) => normalise(t) === normalise(pendingTag),
                  )
                      ? values.tags
                      : [...values.tags, pendingTag],
              }
            : values;

        const validation = validateArticleForm(submitValues);
        if (!validation.ok) {
            setFieldErrors(validation.errors);
            return;
        }

        try {
            if (mode === 'create') {
                await createMutation.mutateAsync(
                    toCreateRequest(submitValues, targetStatus),
                );
            } else if (article) {
                await updateMutation.mutateAsync({
                    slug: article.slug,
                    data: toUpdateRequest(submitValues, article, targetStatus),
                });
            }
            router.push('/admin/articles');
            router.refresh();
        } catch (err) {
            if (err instanceof ArticleFieldError) {
                setFieldErrors(err.fieldErrors as FieldErrors);
                return;
            }
            setFormError(
                (err as Error).message ?? 'Failed to save the article.',
            );
        }
    }

    return (
        <div className="space-y-6">
            <form
                onSubmit={(e) => e.preventDefault()}
                className="space-y-6"
                aria-label={mode === 'create' ? 'New article' : 'Edit article'}
            >
                {/* The fields, two columns on wide screens */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div>
                        <label
                            htmlFor="article-title"
                            className="block text-sm font-medium"
                        >
                            Title{' '}
                            <span className="text-red-500" aria-hidden="true">
                                *
                            </span>
                        </label>
                        <input
                            id="article-title"
                            type="text"
                            className="mt-1 w-full form-input"
                            value={values.title}
                            onChange={(e) => handleTitleChange(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.title)}
                        />
                        {fieldErrors.title ? (
                            <p
                                className="mt-1 text-xs text-red-600"
                                role="alert"
                            >
                                {fieldErrors.title}
                            </p>
                        ) : null}
                    </div>

                    <div>
                        <label
                            htmlFor="article-slug"
                            className="block text-sm font-medium"
                        >
                            Slug{' '}
                            <span className="text-red-500" aria-hidden="true">
                                *
                            </span>
                        </label>
                        <input
                            id="article-slug"
                            type="text"
                            className="mt-1 w-full form-input"
                            value={values.slug}
                            onChange={(e) => handleSlugChange(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.slug)}
                            autoComplete="off"
                        />
                        <p className="mt-1 text-xs text-muted-foreground">
                            Lives at <code>/writing/{values.slug || '…'}</code>
                        </p>
                        {fieldErrors.slug ? (
                            <p
                                className="mt-1 text-xs text-red-600"
                                role="alert"
                            >
                                {fieldErrors.slug}
                            </p>
                        ) : null}
                    </div>

                    <div>
                        <label
                            htmlFor="article-summary"
                            className="block text-sm font-medium"
                        >
                            Summary
                        </label>
                        <textarea
                            id="article-summary"
                            className="mt-1 w-full form-input"
                            rows={2}
                            value={values.summary}
                            onChange={(e) =>
                                setField('summary', e.target.value)
                            }
                        />
                        <SuggestControl
                            field="article-summary"
                            label="Summary"
                            value={values.summary}
                            onAccept={(next) => setField('summary', next)}
                            context={articleContext(values, true)}
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="article-tag-input"
                            className="block text-sm font-medium mb-1"
                        >
                            Tags
                        </label>
                        {values.tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1 mb-2">
                                {values.tags.map((tag, i) => (
                                    <span
                                        key={`${tag}-${i}`}
                                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-accent-subtle text-accent border border-accent/30"
                                    >
                                        {tag}
                                        <button
                                            type="button"
                                            aria-label={`Remove ${tag}`}
                                            className="leading-none hover:text-red-500 cursor-pointer"
                                            onClick={() => removeTag(i)}
                                        >
                                            &times;
                                        </button>
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        <input
                            id="article-tag-input"
                            ref={tagInputRef}
                            type="text"
                            className="w-full form-input"
                            placeholder="Type a tag and press Enter or comma"
                            value={tagInput}
                            autoComplete="off"
                            onChange={(e) => setTagInput(e.target.value)}
                            onBlur={() => commitTag(tagInput)}
                            onKeyDown={handleTagKeyDown}
                        />
                    </div>
                </div>

                {/* The body, full width */}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {bodyMode === 'source' ? (
                            <label
                                htmlFor="article-body"
                                className="block text-sm font-medium"
                            >
                                Body (Markdown){' '}
                                <span
                                    className="text-red-500"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </label>
                        ) : (
                            <p className="block text-sm font-medium">
                                Body{' '}
                                <span
                                    className="text-red-500"
                                    aria-hidden="true"
                                >
                                    *
                                </span>
                            </p>
                        )}
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                className="btn btn--outline min-h-0 px-3 py-1 text-xs"
                                onClick={
                                    bodyMode === 'visual'
                                        ? showSource
                                        : showVisual
                                }
                            >
                                {bodyMode === 'visual'
                                    ? 'Edit Markdown source'
                                    : 'Back to the visual editor'}
                            </button>
                            <button
                                type="button"
                                className="btn btn--outline min-h-0 px-3 py-1 text-xs"
                                disabled={isUploading}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                {isUploading ? 'Uploading…' : 'Upload image'}
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={handleFileChange}
                            />
                        </div>
                    </div>
                    {parseError ? (
                        <p className="mt-1 text-xs text-red-600" role="alert">
                            The visual editor can&rsquo;t show this body, so
                            it&rsquo;s open as Markdown. Fix what it
                            couldn&rsquo;t read (often raw HTML, a comment, or a
                            bare <code>&lt;https://…&gt;</code> link), then go
                            back. Its message: {parseError}
                        </p>
                    ) : null}
                    {bodyMode === 'visual' ? (
                        <div className="mt-1">
                            <MarkdownEditor
                                key={editorKey}
                                markdown={values.body}
                                onChange={(next) => setField('body', next)}
                                onParseError={handleParseError}
                                onBlur={() => {
                                    visualSelection.current =
                                        editorRef.current?.getSelectionMarkdown() ??
                                        null;
                                }}
                                uploadImage={uploadForEditor}
                                editorRef={editorRef}
                            />
                        </div>
                    ) : (
                        <textarea
                            id="article-body"
                            ref={bodyRef}
                            className="mt-1 w-full form-input font-mono text-sm"
                            rows={24}
                            value={values.body}
                            onChange={(e) => setField('body', e.target.value)}
                            onDrop={handleBodyDrop}
                            onPaste={handleBodyPaste}
                            aria-invalid={Boolean(fieldErrors.body)}
                            spellCheck
                        />
                    )}
                    <SuggestControl
                        field="article-body"
                        label="Body"
                        value={values.body}
                        onAccept={acceptBodySuggestion}
                        context={articleContext(values, false)}
                        selection={bodySelection}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                        Upload, drag-and-drop, or paste an image to insert it at
                        the cursor. Upload a light + dark pair (e.g.{' '}
                        <code>foo.svg</code> and <code>foo_dark.svg</code>) to
                        insert one theme-swapping image. Callouts and library
                        cards are in the toolbar; see{' '}
                        <code>docs/article-components.md</code>.
                    </p>
                    {uploadError ? (
                        <p className="mt-1 text-xs text-red-600" role="alert">
                            {uploadError}
                        </p>
                    ) : null}
                    {fieldErrors.body ? (
                        <p className="mt-1 text-xs text-red-600" role="alert">
                            {fieldErrors.body}
                        </p>
                    ) : null}
                </div>
            </form>

            {formError ? (
                <p role="alert" className="text-sm text-red-600">
                    {formError}
                </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={isSaving}
                    onClick={() => save(ArticleStatus.Draft)}
                >
                    {isSaving ? 'Saving…' : 'Save as draft'}
                </button>

                {isPublished ? (
                    <>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={isSaving}
                            onClick={() => save(ArticleStatus.Published)}
                        >
                            Save (published)
                        </button>
                        <button
                            type="button"
                            className="btn"
                            disabled={isSaving}
                            onClick={() => save(ArticleStatus.Draft)}
                        >
                            Unpublish
                        </button>
                    </>
                ) : (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={isSaving}
                        onClick={() => save(ArticleStatus.Published)}
                    >
                        Publish
                    </button>
                )}

                <button
                    type="button"
                    className="btn"
                    disabled={isSaving}
                    onClick={() => router.push('/admin/articles')}
                >
                    Cancel
                </button>
            </div>
        </div>
    );
}
