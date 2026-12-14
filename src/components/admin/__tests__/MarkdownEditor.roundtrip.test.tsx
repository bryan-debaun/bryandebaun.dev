import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MDXEditorMethods } from '@mdxeditor/editor';
import { act, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import ArticleBody from '@/components/ArticleBody';
import MarkdownEditor from '../MarkdownEditor';

// The visual editor's round-trip (#202, ADR 0008): loading a body is not an
// edit, what it saves renders the same page as what was stored, and saving
// again changes nothing. Fixtures cover what the spike found hard.

beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
    window.matchMedia ??= ((query: string) => ({
        matches: false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        onchange: null,
        dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    const rect = {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        toJSON() {},
    };
    Range.prototype.getBoundingClientRect ??= () => rect as DOMRect;
    Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
    document.elementFromPoint ??= () => null;
});

const dir = join(__dirname, 'fixtures', 'markdown');
const fixtures = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const);

/** What the editor would save for `markdown`, and whether loading "edited" it. */
async function roundTrip(markdown: string) {
    const ref = createRef<MDXEditorMethods>();
    const onChange = vi.fn();
    const onParseError = vi.fn();
    const view = render(
        <MarkdownEditor
            markdown={markdown}
            onChange={onChange}
            onParseError={onParseError}
            uploadImage={async () => '/uploaded.png'}
            editorRef={ref}
        />,
    );
    await act(async () => {});
    const out = ref.current!.getMarkdown();
    view.unmount();
    return {
        out: out === '' || out.endsWith('\n') ? out : `${out}\n`,
        onChange,
        onParseError,
    };
}

const page = (markdown: string) =>
    renderToStaticMarkup(<ArticleBody body={markdown} />)
        .replace(/\s+/g, ' ')
        .replace(/> </g, '><');

describe('MarkdownEditor round-trip (#202)', () => {
    it.each(fixtures)(
        '%s: loads without an edit, saves the same page, then holds',
        async (_, stored) => {
            const first = await roundTrip(stored);
            expect(first.onParseError).not.toHaveBeenCalled();
            expect(first.onChange).not.toHaveBeenCalled();
            expect(page(first.out)).toBe(page(stored));

            const second = await roundTrip(first.out);
            expect(second.out).toBe(first.out);
        },
    );

    it('reports a body it cannot represent instead of loading it', async () => {
        // Raw HTML (a comment here) is a parse error under
        // suppressHtmlProcessing, never a silent drop (ADR 0008).
        const { onParseError } = await roundTrip(
            'Text <!-- a note --> more.\n',
        );
        expect(onParseError).toHaveBeenCalled();
    });

    it('passes an edit on with the final newline the stored bodies keep', async () => {
        const ref = createRef<MDXEditorMethods>();
        const onChange = vi.fn();
        render(
            <MarkdownEditor
                markdown={'First.\n'}
                onChange={onChange}
                onParseError={vi.fn()}
                uploadImage={async () => '/uploaded.png'}
                editorRef={ref}
            />,
        );
        await act(async () => {});
        await act(async () => ref.current!.focus());
        await act(async () => ref.current!.insertMarkdown(' Second.'));
        const saved = onChange.mock.lastCall?.[0] as string;
        expect(saved).toContain('Second.');
        expect(saved).toContain('First.');
        expect(saved.endsWith('\n')).toBe(true);
    });
});
