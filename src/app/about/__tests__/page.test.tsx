import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import About from '../page';

describe('About page', () => {
    it('has one page heading and a labelled section for each topic', () => {
        render(<About />);
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        const sections = screen
            .getAllByRole('heading', { level: 2 })
            .map((h) => h.textContent);
        expect(sections).toEqual([
            'Why BAD',
            'How I work',
            'Off the clock',
            'Get in touch',
        ]);
    });

    it('lists the working principles in order', () => {
        render(<About />);
        const list = screen.getByRole('list');
        expect(
            within(list)
                .getAllByRole('heading', { level: 3 })
                .map((h) => h.textContent),
        ).toEqual([
            'Reliable by design',
            'Built to change',
            'Domain- and behavior-driven',
            'Teach as I go',
        ]);
    });

    it('links to writing, the library, contact and the résumé', () => {
        render(<About />);
        for (const [name, href] of [
            ['write', '/writing'],
            ['library', '/media'],
            ['contact form', '/contact'],
            ['résumé', '/resume'],
        ]) {
            expect(screen.getByRole('link', { name })).toHaveProperty(
                'pathname',
                href,
            );
        }
    });
});
