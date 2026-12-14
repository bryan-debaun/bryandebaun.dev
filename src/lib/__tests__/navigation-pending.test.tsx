import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import {
    GIVE_UP_MS,
    endNavigation,
    holdLoading,
    startNavigation,
    useNavigationPending,
} from '../navigation-pending';

function Probe() {
    return <p>{useNavigationPending() ? 'pending' : 'idle'}</p>;
}

afterEach(() => {
    act(() => endNavigation());
    vi.useRealTimers();
});

describe('navigation pending', () => {
    it('is pending from a start until its end', () => {
        render(<Probe />);
        expect(screen.getByText('idle')).toBeTruthy();
        act(() => startNavigation());
        expect(screen.getByText('pending')).toBeTruthy();
        act(() => endNavigation());
        expect(screen.getByText('idle')).toBeTruthy();
    });

    it('gives up on a navigation that never lands', () => {
        vi.useFakeTimers();
        render(<Probe />);
        act(() => startNavigation());
        act(() => vi.advanceTimersByTime(GIVE_UP_MS - 1));
        expect(screen.getByText('pending')).toBeTruthy();
        act(() => vi.advanceTimersByTime(1));
        expect(screen.getByText('idle')).toBeTruthy();
    });

    it('restarts the give-up clock on a second start', () => {
        vi.useFakeTimers();
        render(<Probe />);
        act(() => startNavigation());
        act(() => vi.advanceTimersByTime(GIVE_UP_MS - 10));
        act(() => startNavigation());
        act(() => vi.advanceTimersByTime(GIVE_UP_MS - 10));
        expect(screen.getByText('pending')).toBeTruthy();
    });

    it('stays loading while a placeholder holds it, after the URL lands', () => {
        render(<Probe />);
        act(() => startNavigation());
        let release = () => {};
        act(() => {
            release = holdLoading();
        });
        act(() => endNavigation());
        expect(screen.getByText('pending')).toBeTruthy();
        act(() => release());
        expect(screen.getByText('idle')).toBeTruthy();
        // Releasing twice can't free someone else's hold.
        let other = () => {};
        act(() => {
            other = holdLoading();
        });
        act(() => release());
        expect(screen.getByText('pending')).toBeTruthy();
        act(() => other());
    });
});
