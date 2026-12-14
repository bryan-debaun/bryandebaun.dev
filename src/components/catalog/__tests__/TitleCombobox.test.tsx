import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { Suggestion } from '@/lib/catalog/lookup';
import TitleCombobox, { SUGGEST_DELAY_MS } from '../TitleCombobox';

const source = { name: 'TMDB' as const, id: '1', url: 'https://x' };
const heat: Suggestion = {
    lookupId: '949',
    title: 'Heat',
    year: 1995,
    credit: 'Michael Mann',
    imageUrl: null,
    source,
};
const heat2: Suggestion = {
    ...heat,
    lookupId: '2',
    title: 'Heat 2',
    year: 2026,
};

function Harness({
    suggest,
    onPick = () => {},
}: {
    suggest: (q: string, s: AbortSignal) => Promise<Suggestion[]>;
    onPick?: (s: Suggestion) => void;
}) {
    const [value, setValue] = useState('');
    return (
        <form onSubmit={(e) => e.preventDefault()}>
            <TitleCombobox
                id="title"
                label="Title"
                value={value}
                onChange={setValue}
                onPick={(s) => {
                    setValue(s.title);
                    onPick(s);
                }}
                suggest={suggest}
            />
        </form>
    );
}

const input = () => screen.getByRole('combobox', { name: 'Title' });
const type = (text: string) =>
    fireEvent.change(input(), { target: { value: text } });
const settle = () =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS);
    });

afterEach(() => vi.useRealTimers());

describe('TitleCombobox (#213)', () => {
    it('asks once, after typing stops, and not under 2 characters', async () => {
        vi.useFakeTimers();
        const suggest = vi.fn(async (_q: string, _s: AbortSignal) => [heat]);
        render(<Harness suggest={suggest} />);

        type('h');
        await settle();
        expect(suggest).not.toHaveBeenCalled();

        type('he');
        type('hea');
        await act(async () => {
            await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS - 1);
        });
        expect(suggest).not.toHaveBeenCalled();
        type('heat');
        await settle();
        expect(suggest).toHaveBeenCalledTimes(1);
        expect(suggest.mock.calls[0][0]).toBe('heat');
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(
            screen.getByRole('option', { name: 'Heat (1995), Michael Mann' }),
        ).toBeTruthy();
        expect(screen.getByRole('status').textContent).toBe(
            '1 suggestion, use the arrow keys to choose',
        );
    });

    it('picks with the arrow keys and Enter, without searching again', async () => {
        vi.useFakeTimers();
        const suggest = vi.fn(async (_q: string, _s: AbortSignal) => [
            heat,
            heat2,
        ]);
        const onPick = vi.fn();
        render(<Harness suggest={suggest} onPick={onPick} />);
        type('heat');
        await settle();

        fireEvent.keyDown(input(), { key: 'ArrowDown' });
        fireEvent.keyDown(input(), { key: 'ArrowDown' });
        const second = screen.getByRole('option', { name: /Heat 2/ });
        expect(second.getAttribute('aria-selected')).toBe('true');
        expect(input().getAttribute('aria-activedescendant')).toBe(second.id);

        const enter = fireEvent.keyDown(input(), { key: 'Enter' });
        expect(enter).toBe(false); // default prevented: the form isn't submitted
        expect(onPick).toHaveBeenCalledWith(heat2);
        expect((input() as HTMLInputElement).value).toBe('Heat 2');
        expect(input().getAttribute('aria-expanded')).toBe('false');

        await settle();
        expect(suggest).toHaveBeenCalledTimes(1);
    });

    it('leaves Enter to the form when nothing is highlighted', async () => {
        vi.useFakeTimers();
        render(<Harness suggest={async () => [heat]} />);
        type('heat');
        await settle();
        expect(fireEvent.keyDown(input(), { key: 'Enter' })).toBe(true);
    });

    it('closes on Escape without letting it reach the dialog', async () => {
        vi.useFakeTimers();
        const outer = vi.fn();
        render(
            // biome-ignore lint/a11y/noStaticElementInteractions: a stand-in for the dialog
            <div onKeyDown={outer}>
                <Harness suggest={async () => [heat]} />
            </div>,
        );
        type('heat');
        await settle();
        fireEvent.keyDown(input(), { key: 'Escape' });
        expect(input().getAttribute('aria-expanded')).toBe('false');
        expect(outer).not.toHaveBeenCalled();

        // With the list closed, Escape is the dialog's again.
        fireEvent.keyDown(input(), { key: 'Escape' });
        expect(outer).toHaveBeenCalledTimes(1);
    });

    it('a pick by mouse works too', async () => {
        vi.useFakeTimers();
        const onPick = vi.fn();
        render(<Harness suggest={async () => [heat]} onPick={onPick} />);
        type('heat');
        await settle();
        fireEvent.click(screen.getByRole('option', { name: /Heat/ }));
        expect(onPick).toHaveBeenCalledWith(heat);
    });

    it('says so, quietly, when the catalog is down; typing still works', async () => {
        vi.useFakeTimers();
        render(
            <Harness
                suggest={async () => {
                    throw new Error('503');
                }}
            />,
        );
        type('heat');
        await settle();
        expect(screen.getByRole('status').textContent).toBe(
            'Suggestions unavailable',
        );
        expect(input().getAttribute('aria-expanded')).toBe('false');
        expect((input() as HTMLInputElement).value).toBe('heat');
    });

    it('cancels the older request when typing goes on', async () => {
        vi.useFakeTimers();
        const signals: AbortSignal[] = [];
        const suggest = vi.fn(
            (_q: string, signal: AbortSignal) =>
                new Promise<Suggestion[]>(() => {
                    signals.push(signal);
                }),
        );
        render(<Harness suggest={suggest} />);
        type('heat');
        await settle();
        type('heat 2');
        expect(signals[0].aborted).toBe(true);
    });
});
