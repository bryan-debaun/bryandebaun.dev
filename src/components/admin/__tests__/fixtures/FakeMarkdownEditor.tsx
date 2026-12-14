import { useEffect, useImperativeHandle, useState } from 'react';
import type { MDXEditorMethods } from '@mdxeditor/editor';
import { vi } from 'vitest';
import type { MarkdownEditorProps } from '../../MarkdownEditor';

/**
 * What the tests can set or check on the stand-in: the selection it reports,
 * and the bodies it was given through its ref.
 */
export const fakeEditor = {
    selection: '',
    setMarkdown: vi.fn<(md: string) => void>(),
};

/**
 * A stand-in for the visual editor in `ArticleEditor` tests: a textarea with
 * the same props and ref methods. Like MDXEditor, it reports edits but not
 * `setMarkdown`, and gives up on a body with an HTML comment.
 */
export default function FakeMarkdownEditor({
    markdown,
    onChange,
    onParseError,
    onBlur,
    editorRef,
}: MarkdownEditorProps) {
    const [text, setText] = useState(markdown);

    useEffect(() => {
        if (markdown.includes('<!--')) onParseError('Unexpected character !');
        // On mount only, as MDXEditor reads its markdown prop once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useImperativeHandle(
        editorRef,
        () =>
            ({
                getMarkdown: () => text,
                setMarkdown: (md: string) => {
                    fakeEditor.setMarkdown(md);
                    setText(md);
                },
                insertMarkdown: (md: string) => {
                    const next = `${text}${md}\n`;
                    setText(next);
                    onChange(next);
                },
                focus: () => {},
                getSelectionMarkdown: () => fakeEditor.selection,
            }) as unknown as MDXEditorMethods,
        [text, onChange],
    );

    return (
        <textarea
            aria-label="Visual editor"
            value={text}
            onChange={(e) => {
                setText(e.target.value);
                onChange(e.target.value);
            }}
            onBlur={() => onBlur?.()}
        />
    );
}
