import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Article } from '@bryandebaun/mcp-client';
import type { SuggestRequest } from '@/lib/ai/prose';
import { fakeEditor } from './fixtures/FakeMarkdownEditor';

vi.mock('@/lib/hooks/useAdminArticles', () => ({
    useAdminArticles: () => ({
        createMutation: { isPending: false, mutateAsync: vi.fn() },
        updateMutation: { isPending: false, mutateAsync: vi.fn() },
    }),
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('next/dynamic', async () => {
    const fake = await import('./fixtures/FakeMarkdownEditor');
    return { default: () => fake.default };
});

const streamSuggestion = vi.fn();
vi.mock('@/lib/ai/suggest-client', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/ai/suggest-client')>()),
    streamSuggestion: (...args: unknown[]) => streamSuggestion(...args),
}));

import ArticleEditor from '../ArticleEditor';

function article(body: string): Article {
    return {
        title: 'T',
        slug: 't',
        summary: '',
        tags: [],
        body,
        status: 'draft',
    } as unknown as Article;
}

const visual = () =>
    screen.getByLabelText<HTMLTextAreaElement>('Visual editor');
const source = () =>
    screen.getByLabelText<HTMLTextAreaElement>(/Body \(Markdown\)/);
const toggle = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));

async function suggest(action: string, chunks: string[]) {
    streamSuggestion.mockImplementationOnce(
        async (_req: SuggestRequest, onText: (t: string) => void) => {
            for (const c of chunks) onText(c);
            return { stopReason: 'end_turn' };
        },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Suggest: Body' }));
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: action }));
    });
}

describe('ArticleEditor body', () => {
    beforeEach(() => {
        streamSuggestion.mockReset();
        fakeEditor.selection = '';
        fakeEditor.setMarkdown.mockReset();
    });

    it('opens the body in the visual editor', () => {
        render(<ArticleEditor mode="edit" article={article('Hello.\n')} />);
        expect(visual().value).toBe('Hello.\n');
        expect(screen.queryByLabelText(/Body \(Markdown\)/)).toBeNull();
    });

    it('keeps edits when switching to the source and back', () => {
        render(<ArticleEditor mode="edit" article={article('Hello.\n')} />);
        fireEvent.change(visual(), { target: { value: 'Visual edit.\n' } });

        toggle('Edit Markdown source');
        expect(source().value).toBe('Visual edit.\n');
        fireEvent.change(source(), { target: { value: 'Source edit.\n' } });

        toggle('Back to the visual editor');
        expect(visual().value).toBe('Source edit.\n');
    });

    it('falls back to the source when the visual editor can’t read the body', () => {
        const body = '<!-- a note -->\nHello.\n';
        render(<ArticleEditor mode="edit" article={article(body)} />);

        expect(source().value).toBe(body);
        expect(screen.getByRole('alert')).toHaveTextContent(
            /can’t show this body.*Unexpected character/,
        );
    });

    it('lets the assistant rewrite the passage selected in the visual editor', async () => {
        render(
            <ArticleEditor
                mode="edit"
                article={article('Keep this. Fix thsi. Keep too.\n')}
            />,
        );
        fakeEditor.selection = 'Fix thsi.';
        fireEvent.blur(visual());
        await suggest('Proofread', ['Fix this.']);

        expect(streamSuggestion.mock.calls[0][0]).toMatchObject({
            text: 'Fix thsi.',
            partial: true,
        });
        toggle('Accept');
        const next = 'Keep this. Fix this. Keep too.\n';
        expect(fakeEditor.setMarkdown).toHaveBeenCalledWith(next);
        toggle('Edit Markdown source');
        expect(source().value).toBe(next);
    });

    it('works on the whole body when the selection isn’t in the Markdown', async () => {
        render(<ArticleEditor mode="edit" article={article('A *b* c.\n')} />);
        fakeEditor.selection = 'A _b_ c.';
        fireEvent.blur(visual());
        await suggest('Proofread', ['A *b* c!\n']);

        expect(streamSuggestion.mock.calls[0][0]).toMatchObject({
            text: 'A *b* c.\n',
        });
        expect(
            screen.getByText(/couldn’t be found in the Markdown/),
        ).toBeInTheDocument();
    });
});
