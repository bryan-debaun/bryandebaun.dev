import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { MAX_TEXT_CHARS, applySuggestion, parseSuggestRequest } from '../prose';
import { buildProsePrompt } from '../prose-prompt';

describe('parseSuggestRequest', () => {
    const base = { field: 'resume-summary', action: 'tighten', text: 'Hi.' };

    it('accepts a valid request and normalises the optional fields', () => {
        expect(
            parseSuggestRequest({ ...base, context: '  Headline: X  ' }),
        ).toEqual({
            ok: true,
            value: {
                ...base,
                partial: false,
                instruction: undefined,
                context: 'Headline: X',
            },
        });
    });

    it.each([
        [null, 'Invalid request body.'],
        [{ ...base, field: 'privateContact' }, 'Unknown field.'],
        [{ ...base, action: 'delete' }, 'Unknown action.'],
        [{ ...base, text: 42 }, 'Text is required.'],
        [{ ...base, partial: 'yes' }, 'Invalid request body.'],
        [{ ...base, text: '   ' }, 'There is no text to work on yet.'],
        [{ ...base, action: 'custom' }, 'Say what you want changed.'],
        [
            { ...base, text: 'x'.repeat(MAX_TEXT_CHARS + 1) },
            'The text is too long to send.',
        ],
    ])('rejects %j', (body, error) => {
        expect(parseSuggestRequest(body)).toEqual({ ok: false, error });
    });

    it('lets a custom instruction draft an empty field', () => {
        const parsed = parseSuggestRequest({
            ...base,
            action: 'custom',
            text: '',
            instruction: ' Write one. ',
        });
        expect(parsed.ok && parsed.value.instruction).toBe('Write one.');
    });
});

describe('buildProsePrompt', () => {
    it('frames field, context, text and request, at low effort', () => {
        const req = buildProsePrompt({
            field: 'article-summary',
            action: 'proofread',
            text: 'Teh summary.',
            context: 'Article title: Hello',
        });
        expect(req.effort).toBe('low');
        expect(req.prompt).toContain('<context>');
        expect(req.prompt).toContain('Article title: Hello');
        expect(req.prompt).toContain('Teh summary.');
        expect(req.prompt).toContain('Fix spelling, grammar and punctuation');
        expect(req.system).toContain('Reply with the replacement text only');
    });

    it('drafts an empty field from the instruction, at medium effort', () => {
        const req = buildProsePrompt({
            field: 'resume-highlights',
            action: 'custom',
            text: '',
            instruction: 'Three bullets about the migration.',
        });
        expect(req.effort).toBe('medium');
        expect(req.prompt).toContain('write it from scratch');
        expect(req.prompt).toContain('Three bullets about the migration.');
        expect(req.prompt).not.toContain('<context>');
    });

    it('says when the text is only a selected passage', () => {
        const req = buildProsePrompt({
            field: 'article-body',
            action: 'tighten',
            text: 'A passage.',
            partial: true,
        });
        expect(req.prompt).toContain('selected passage');
        expect(req.maxTokens).toBeGreaterThan(8_000);
    });
});

describe('applySuggestion', () => {
    it('replaces the whole field, trimmed', () => {
        expect(
            applySuggestion({ original: 'old', start: 0, end: 3 }, '  new\n'),
        ).toBe('new');
    });

    it('splices a selection and keeps the whitespace around it', () => {
        const original = 'Intro.\n\n  a wordy middle bit \n\nOutro.';
        const start = original.indexOf('  a');
        const end = original.indexOf('\n\nOutro');
        expect(applySuggestion({ original, start, end }, 'Middle.')).toBe(
            'Intro.\n\n  Middle. \n\nOutro.',
        );
    });

    it('fills a blank selection without doubling its whitespace', () => {
        expect(
            applySuggestion({ original: 'a\n\n\nb', start: 1, end: 4 }, 'x'),
        ).toBe('a\n\n\nxb');
    });
});
