import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SuggestRequest } from '@/lib/ai/prose';

const streamSuggestion = vi.fn();
vi.mock('@/lib/ai/suggest-client', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/ai/suggest-client')>()),
    streamSuggestion: (...args: unknown[]) => streamSuggestion(...args),
}));

import { SuggestionError } from '@/lib/ai/suggest-client';
import SuggestControl, { textareaSelection } from '../SuggestControl';

/** Make the next request stream `chunks`, then finish with `stopReason`. */
function answer(chunks: string[], stopReason = 'end_turn') {
    streamSuggestion.mockImplementationOnce(
        async (_req: SuggestRequest, onText: (t: string) => void) => {
            for (const c of chunks) onText(c);
            return { stopReason };
        },
    );
}

function Harness({
    initial,
    withTextarea = false,
}: {
    initial: string;
    withTextarea?: boolean;
}) {
    const [value, setValue] = useState(initial);
    const ref = useRef<HTMLTextAreaElement>(null);
    return (
        <>
            <textarea
                aria-label="Body"
                ref={ref}
                value={value}
                onChange={(e) => setValue(e.target.value)}
            />
            <SuggestControl
                field="article-body"
                label="Body"
                value={value}
                onAccept={setValue}
                context="Article title: T"
                selection={
                    withTextarea
                        ? () => textareaSelection(ref.current)
                        : undefined
                }
            />
        </>
    );
}

const body = () => screen.getByLabelText<HTMLTextAreaElement>('Body');

async function openAnd(name: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Suggest: Body' }));
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
    });
}

describe('SuggestControl', () => {
    beforeEach(() => streamSuggestion.mockReset());

    it('shows the suggestion and only changes the field on Accept', async () => {
        render(<Harness initial="A very wordy draft." />);
        answer(['A tight', ' draft.']);
        await openAnd('Tighten');

        expect(screen.getByTestId('suggestion')).toHaveTextContent(
            'A tight draft.',
        );
        expect(body().value).toBe('A very wordy draft.');

        fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
        expect(body().value).toBe('A tight draft.');
        expect(streamSuggestion.mock.calls[0][0]).toMatchObject({
            field: 'article-body',
            action: 'tighten',
            text: 'A very wordy draft.',
            partial: false,
            context: 'Article title: T',
        });
    });

    it('leaves the field alone on Discard', async () => {
        render(<Harness initial="Original." />);
        answer(['Changed.']);
        await openAnd('Proofread');
        fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
        expect(body().value).toBe('Original.');
        expect(screen.queryByTestId('suggestion')).not.toBeInTheDocument();
    });

    it('rewrites only the selected passage', async () => {
        render(
            <Harness initial="Keep this. Fix thsi. Keep too." withTextarea />,
        );
        const start = 'Keep this. '.length;
        body().setSelectionRange(start, start + 'Fix thsi.'.length);
        answer(['Fix this.']);
        await openAnd('Proofread');

        expect(streamSuggestion.mock.calls[0][0]).toMatchObject({
            text: 'Fix thsi.',
            partial: true,
        });
        expect(screen.getByText(/for your selection/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
        expect(body().value).toBe('Keep this. Fix this. Keep too.');
    });

    it('works on the whole field when the selection can’t be pinned', async () => {
        const onAccept = vi.fn();
        render(
            <SuggestControl
                field="article-body"
                label="Body"
                value="One. Two."
                onAccept={onAccept}
                selection={() => 'unmatched'}
            />,
        );
        answer(['Uno. Dos.']);
        await openAnd('Proofread');

        expect(streamSuggestion.mock.calls[0][0]).toMatchObject({
            text: 'One. Two.',
        });
        expect(streamSuggestion.mock.calls[0][0].partial).toBeFalsy();
        expect(
            screen.getByText(/couldn’t be found in the Markdown/),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
        expect(onAccept).toHaveBeenCalledWith('Uno. Dos.');
    });

    it('refuses to apply a suggestion after the field changed', async () => {
        render(<Harness initial="Before." />);
        answer(['After.']);
        await openAnd('Tighten');
        fireEvent.change(body(), { target: { value: 'Edited meanwhile.' } });
        fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
        expect(body().value).toBe('Edited meanwhile.');
        expect(screen.getByRole('alert')).toHaveTextContent(/field changed/);
    });

    it('sends a custom instruction on Enter, and can draft an empty field', async () => {
        render(<Harness initial="" />);
        fireEvent.click(screen.getByRole('button', { name: 'Suggest: Body' }));
        expect(screen.getByRole('button', { name: 'Tighten' })).toBeDisabled();

        answer(['A fresh intro.']);
        const input = screen.getByLabelText('Instruction for Body');
        fireEvent.change(input, { target: { value: 'Write an intro' } });
        await act(async () => {
            fireEvent.keyDown(input, { key: 'Enter' });
        });
        expect(streamSuggestion.mock.calls[0][0]).toMatchObject({
            action: 'custom',
            instruction: 'Write an intro',
            text: '',
        });
        fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
        expect(body().value).toBe('A fresh intro.');
    });

    it('shows the error and offers no Accept when the request fails', async () => {
        render(<Harness initial="Text." />);
        streamSuggestion.mockRejectedValueOnce(
            new SuggestionError('The writing assistant is busy.'),
        );
        await openAnd('Tighten');
        expect(screen.getByRole('alert')).toHaveTextContent(
            'The writing assistant is busy.',
        );
        expect(
            screen.queryByRole('button', { name: 'Accept' }),
        ).not.toBeInTheDocument();
    });

    it('warns when the suggestion was cut off', async () => {
        render(<Harness initial="Text." />);
        answer(['Partial'], 'max_tokens');
        await openAnd('Tighten');
        expect(screen.getByText(/cut off/)).toBeInTheDocument();
    });
});
