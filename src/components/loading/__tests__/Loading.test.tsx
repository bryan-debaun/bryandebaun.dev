import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { LoadingRegion, TableSkeleton } from '../Loading';
import { SLOW_AFTER_MS } from '../LoadingCue';

afterEach(() => vi.useRealTimers());

describe('LoadingRegion', () => {
    it('names what is loading and hides the placeholders from assistive tech', () => {
        render(
            <LoadingRegion label="Loading the media library">
                <TableSkeleton rows={2} />
            </LoadingRegion>,
        );
        const status = screen.getByRole('status');
        expect(status.getAttribute('aria-busy')).toBe('true');
        expect(status.textContent).toContain('Loading the media library');
        expect(status.querySelector('[aria-hidden="true"]')).toBeTruthy();
    });

    it('says it is still loading once a load runs long', () => {
        vi.useFakeTimers();
        render(
            <LoadingRegion label="Loading">
                <p>placeholder</p>
            </LoadingRegion>,
        );
        expect(screen.getByText('Loading…')).toBeTruthy();
        act(() => vi.advanceTimersByTime(SLOW_AFTER_MS));
        expect(screen.getByText(/Still loading/)).toBeTruthy();
        expect(screen.queryByText('Loading…')).toBeNull();
    });

    it('keeps saying what is loading when there is no slow line', () => {
        vi.useFakeTimers();
        render(
            <LoadingRegion label="Loading" slow={null}>
                <p>placeholder</p>
            </LoadingRegion>,
        );
        act(() => vi.advanceTimersByTime(SLOW_AFTER_MS * 2));
        expect(screen.queryByText(/Still loading/)).toBeNull();
        expect(screen.getByText('Loading…')).toBeTruthy();
    });
});
