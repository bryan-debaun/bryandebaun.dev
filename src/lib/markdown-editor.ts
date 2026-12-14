// The parts of the article editor (#202, ADR 0008) that don't need a DOM:
// how MDXEditor writes Markdown, and how its output is held to the stored
// format.

/**
 * How MDXEditor serializes: the style the stored articles already use, so a
 * visual edit doesn't restyle the whole body.
 */
export const EDITOR_MARKDOWN_OPTIONS = {
    bullet: '-',
    emphasis: '*',
    rule: '-',
} as const;

/**
 * MDXEditor drops the final newline; the stored bodies end with one, and a
 * body that changes only by that would look edited.
 */
export function withTrailingNewline(markdown: string): string {
    if (markdown === '' || markdown.endsWith('\n')) return markdown;
    return `${markdown}\n`;
}

export type SelectionRange = { start: number; end: number };

/**
 * Where a passage selected in the visual editor sits in the Markdown body,
 * so the assistant can change just that part. MDXEditor gives the selection
 * as Markdown; it is pinned only when that Markdown occurs exactly once in
 * the body. Otherwise (a selection inside a table cell, formatting split
 * across it, the same sentence twice) there is no honest answer, and the
 * caller works on the whole body.
 */
export function locateSelection(
    body: string,
    selectionMarkdown: string,
): SelectionRange | null {
    const passage = selectionMarkdown.trim();
    if (passage === '') return null;
    const start = body.indexOf(passage);
    if (start === -1) return null;
    if (body.indexOf(passage, start + 1) !== -1) return null;
    return { start, end: start + passage.length };
}

/** Labels MDXEditor shows, where the defaults don't fit (ADR 0008). */
const LABELS: Record<string, string> = {
    'contentArea.editableMarkdown': 'Article body',
};

/**
 * MDXEditor's `translation`: its English defaults, interpolated the way its
 * own default does (`{{name}}`), with `LABELS` in place of a few.
 */
export function editorTranslation(
    key: string,
    defaultValue: string,
    interpolations?: Record<string, unknown>,
): string {
    const text = LABELS[key] ?? defaultValue;
    return text.replace(/\{\{\s*(\w+)\s*\}\}/gu, (_, name: string) =>
        String(interpolations?.[name] ?? ''),
    );
}
