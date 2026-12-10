import { render, screen, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import Providers from '@/components/Providers';
import { ItemStatus } from '@/lib/types';
import { useBooks } from '../useBooks';

const sampleBook = (id: number, rating?: number) => ({
    id,
    title: `Book ${id}`,
    status: ItemStatus.NOT_STARTED,
    createdAt: '',
    updatedAt: '',
    authors: [],
    rating,
});

function formatRating(v: number | null | undefined) {
    return typeof v === 'number'
        ? Number.isInteger(v)
            ? String(v)
            : v.toFixed(1)
        : '';
}

function Harness({ books }: { books: any[] }) {
    const { rows, toggleStatus } = useBooks(books);
    return (
        <div>
            <div data-testid="rating">
                {formatRating(rows[0]?.rating)}
            </div>
            <button onClick={() => toggleStatus(rows[0])}>toggle</button>
        </div>
    );
}

describe('useBooks override/merge behavior', () => {
    afterEach(() => vi.restoreAllMocks());

    it('applies server override even when using initialBooks as source', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({ id: 1, rating: 9.0 }),
            } as any),
        );

        render(
            <Providers>
                <Harness books={[sampleBook(1, 1.0)]} />
            </Providers>,
        );

        // initial value
        expect(screen.getByTestId('rating')).toHaveTextContent('1');

        // trigger optimistic toggle -> server responds with rating 9.0 -> override should update row even when using initialBooks
        fireEvent.click(screen.getByRole('button', { name: /toggle/i }));

        expect(await screen.findByText('9')).toBeInTheDocument();
    });
});
