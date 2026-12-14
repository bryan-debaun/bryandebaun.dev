import { render, screen, fireEvent } from '@testing-library/react';
import Tabs from '../Tabs';
import { afterEach } from 'vitest';

const tabs = [
    { id: 'a', label: 'A', panel: <div>Panel A</div> },
    { id: 'b', label: 'B', panel: <div>Panel B</div> },
    { id: 'c', label: 'C', panel: <div>Panel C</div> },
];

const tab = (name: string) => screen.getByRole('tab', { name });
const panel = (text: string) =>
    screen.getByText(text).closest('[role="tabpanel"]') as HTMLElement;

describe('Tabs component', () => {
    it('shows the selected panel and switches on click', () => {
        render(<Tabs tabs={tabs} defaultIndex={0} />);
        expect(tab('A')).toHaveAttribute('aria-selected', 'true');
        expect(tab('B')).toHaveAttribute('aria-selected', 'false');
        expect(panel('Panel A').hidden).toBe(false);
        expect(panel('Panel B').hidden).toBe(true);

        fireEvent.click(tab('B'));
        expect(tab('B')).toHaveAttribute('aria-selected', 'true');
        expect(tab('A')).toHaveAttribute('aria-selected', 'false');
        expect(panel('Panel B').hidden).toBe(false);
    });

    it('selects with the arrow keys, Home and End, wrapping at the ends', () => {
        render(<Tabs tabs={tabs} defaultIndex={0} />);
        fireEvent.keyDown(tab('A'), { key: 'ArrowRight' });
        expect(tab('B')).toHaveAttribute('aria-selected', 'true');
        expect(document.activeElement).toBe(tab('B'));

        fireEvent.keyDown(tab('B'), { key: 'End' });
        expect(tab('C')).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(tab('C'), { key: 'ArrowRight' });
        expect(tab('A')).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(tab('A'), { key: 'ArrowLeft' });
        expect(tab('C')).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(tab('C'), { key: 'Home' });
        expect(tab('A')).toHaveAttribute('aria-selected', 'true');
    });

    it('keeps only the selected tab in the tab order', () => {
        render(<Tabs tabs={tabs} defaultIndex={1} />);
        expect(tab('B').tabIndex).toBe(0);
        expect(tab('A').tabIndex).toBe(-1);
        expect(tab('C').tabIndex).toBe(-1);
    });

    it('scrolls its own row instead of widening the page', () => {
        render(<Tabs tabs={tabs} />);
        expect(screen.getByRole('tablist').className).toContain(
            'overflow-x-auto',
        );
    });

    describe('with the selection in the URL (#196)', () => {
        afterEach(() => window.history.replaceState(null, '', '/'));

        it('starts on the tab the URL names', () => {
            render(<Tabs tabs={tabs} selectedId="c" param="tab" />);
            expect(tab('C')).toHaveAttribute('aria-selected', 'true');
        });

        it('starts on the default for a tab it does not have', () => {
            render(<Tabs tabs={tabs} selectedId="zzz" param="tab" />);
            expect(tab('A')).toHaveAttribute('aria-selected', 'true');
        });

        it('records the selection without adding history', () => {
            window.history.replaceState(null, '', '/media?sort=title');
            const before = window.history.length;
            render(<Tabs tabs={tabs} param="tab" />);

            fireEvent.click(tab('B'));
            expect(window.location.search).toBe('?sort=title&tab=b');
            fireEvent.keyDown(tab('B'), { key: 'End' });
            expect(window.location.search).toBe('?sort=title&tab=c');
            // The first tab is the default: it leaves the URL clean.
            fireEvent.click(tab('A'));
            expect(window.location.search).toBe('?sort=title');
            expect(window.history.length).toBe(before);
        });

        it('clears the old tab’s list view on a switch, not on a re-select', () => {
            window.history.replaceState(
                null,
                '',
                '/media?tab=b&sort=title-asc&page=3&open=4&keep=1',
            );
            render(
                <Tabs
                    tabs={tabs}
                    selectedId="b"
                    param="tab"
                    resetParams={['sort', 'page', 'open']}
                />,
            );
            fireEvent.click(tab('B'));
            expect(window.location.search).toBe(
                '?tab=b&sort=title-asc&page=3&open=4&keep=1',
            );
            fireEvent.click(tab('C'));
            expect(window.location.search).toBe('?tab=c&keep=1');
        });

        it('leaves the URL alone without a param', () => {
            window.history.replaceState(null, '', '/somewhere');
            render(<Tabs tabs={tabs} />);
            fireEvent.click(tab('B'));
            expect(window.location.search).toBe('');
        });
    });
});
