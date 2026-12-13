import { describe, expect, it } from 'vitest';
import {
    MAX_BRIEF_CHARS,
    parseBetAssistantEvent,
    parseBetAssistRequest,
} from '../bet-events';

describe('parseBetAssistRequest', () => {
    it('trims a brief', () => {
        expect(parseBetAssistRequest({ brief: '  NFL early games  ' })).toEqual(
            {
                ok: true,
                value: { brief: 'NFL early games' },
            },
        );
    });

    it.each([
        ['no body', null],
        ['no brief', {}],
        ['a blank brief', { brief: '   ' }],
        ['a non-string brief', { brief: 42 }],
        ['a long brief', { brief: 'x'.repeat(MAX_BRIEF_CHARS + 1) }],
    ])('rejects %s', (_label, body) => {
        expect(parseBetAssistRequest(body).ok).toBe(false);
    });
});

describe('parseBetAssistantEvent', () => {
    it('reads steps, results and errors', () => {
        expect(
            parseBetAssistantEvent('{"type":"step","label":"Listing"}'),
        ).toEqual({
            type: 'step',
            label: 'Listing',
        });
        expect(
            parseBetAssistantEvent(
                '{"type":"result","proposal":{"x":1},"model":"m"}',
            ),
        ).toEqual({ type: 'result', proposal: { x: 1 }, model: 'm' });
        expect(parseBetAssistantEvent('{"type":"error"}')).toEqual({
            type: 'error',
            message: 'The assistant stopped partway.',
        });
    });

    it('ignores what it does not know', () => {
        expect(parseBetAssistantEvent('not json')).toBeNull();
        expect(parseBetAssistantEvent('{"type":"step","label":1}')).toBeNull();
        expect(
            parseBetAssistantEvent('{"type":"result","proposal":{}}'),
        ).toBeNull();
        expect(parseBetAssistantEvent('{"type":"text","text":"x"}')).toBeNull();
    });
});
