import { describe, expect, it } from 'vitest';
import {
    editorTranslation,
    locateSelection,
    withTrailingNewline,
} from '@/lib/markdown-editor';

describe('withTrailingNewline', () => {
    it('restores the final newline the editor drops', () => {
        expect(withTrailingNewline('Hello.')).toBe('Hello.\n');
    });

    it('leaves a body that has one, and an empty body, alone', () => {
        expect(withTrailingNewline('Hello.\n')).toBe('Hello.\n');
        expect(withTrailingNewline('')).toBe('');
    });
});

describe('locateSelection', () => {
    const body = 'Keep this. Fix thsi. Keep too.\n';

    it('finds a passage that occurs once', () => {
        expect(locateSelection(body, 'Fix thsi.')).toEqual({
            start: 11,
            end: 20,
        });
    });

    it('ignores the whitespace around a selection', () => {
        expect(locateSelection(body, '\nFix thsi.\n\n')).toEqual({
            start: 11,
            end: 20,
        });
    });

    it('gives no range for nothing selected, a passage not in the body, or one there twice', () => {
        expect(locateSelection(body, '  ')).toBeNull();
        expect(locateSelection(body, 'Gone.')).toBeNull();
        expect(locateSelection(body, 'Keep')).toBeNull();
    });
});

describe('editorTranslation', () => {
    it('names the editable area', () => {
        expect(
            editorTranslation(
                'contentArea.editableMarkdown',
                'editable markdown',
            ),
        ).toBe('Article body');
    });

    it('interpolates the defaults the way MDXEditor does', () => {
        expect(
            editorTranslation('x', 'Change {{ kind }} to {{other}}', {
                kind: 'note',
            }),
        ).toBe('Change note to ');
    });
});
