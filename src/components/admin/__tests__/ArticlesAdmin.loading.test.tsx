import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/lib/hooks/useAdminArticles', () => ({
    useAdminArticles: () => ({
        articles: [],
        isLoading: true,
        isError: false,
        error: null,
        updateMutation: { isPending: false, mutate: vi.fn() },
        deleteMutation: { isPending: false, mutate: vi.fn() },
    }),
}));

import ArticlesAdmin from '../ArticlesAdmin';

describe('ArticlesAdmin while loading', () => {
    it('shows a placeholder instead of an empty table', () => {
        render(<ArticlesAdmin />);
        expect(screen.getByRole('status').textContent).toContain(
            'Loading the articles',
        );
        expect(screen.queryByRole('table')).toBeNull();
    });
});
