import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SectionNav from '../SectionNav';

const ITEMS = [
    { href: '/about', label: 'About' },
    { href: '/projects', label: 'Projects' },
];

function indicator(container: HTMLElement) {
    const el = container.querySelector<HTMLElement>('.site-nav-indicator');
    if (!el) throw new Error('no indicator');
    return el;
}

describe('SectionNav (#69)', () => {
    it('marks the current section and shows the underline under it', () => {
        const { container } = render(
            <SectionNav items={ITEMS} current="/projects" />,
        );
        expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute(
            'aria-current',
            'page',
        );
        expect(screen.getByRole('link', { name: 'About' })).not.toHaveAttribute(
            'aria-current',
        );
        expect(indicator(container).style.opacity).toBe('1');
        // Decorative only: never announced.
        expect(indicator(container)).toHaveAttribute('aria-hidden', 'true');
    });

    it('hides the underline outside the sections, and shows it on hover', () => {
        const { container } = render(
            <SectionNav items={ITEMS} current={null} />,
        );
        expect(indicator(container).style.opacity).toBe('0');

        fireEvent.mouseOver(screen.getByRole('link', { name: 'About' }));
        expect(indicator(container).style.opacity).toBe('1');

        fireEvent.mouseLeave(indicator(container).parentElement as HTMLElement);
        expect(indicator(container).style.opacity).toBe('0');
    });

    it('follows keyboard focus', () => {
        const { container } = render(
            <SectionNav items={ITEMS} current={null} />,
        );
        fireEvent.focus(screen.getByRole('link', { name: 'Projects' }));
        expect(indicator(container).style.opacity).toBe('1');
    });
});
