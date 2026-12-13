import { describe, expect, it } from 'vitest';
import { highlightsToText, textToHighlights } from '../resume-editor';

describe('highlights ↔ text (writing assistant)', () => {
    it('joins non-empty highlights one per line', () => {
        expect(
            highlightsToText([
                { id: 1, value: ' Led the migration ' },
                { id: 2, value: '' },
                { id: 3, value: 'Cut costs 30%' },
            ]),
        ).toBe('Led the migration\nCut costs 30%');
    });

    it('splits lines back into rows, dropping bullets and blank lines', () => {
        const rows = textToHighlights(
            '- Led the migration\n\n• Cut costs 30%\n2. Hired three\n*Kept* this',
        );
        expect(rows.map((r) => r.value)).toEqual([
            'Led the migration',
            'Cut costs 30%',
            'Hired three',
            '*Kept* this',
        ]);
        expect(new Set(rows.map((r) => r.id)).size).toBe(4);
    });
});
