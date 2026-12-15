import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

const { photo } = vi.hoisted(() => ({
    photo: (name: string) => ({
        src: `/${name}.jpg`,
        width: 800,
        height: 1000,
        blurDataURL: 'data:,',
    }),
}));

// A full entry, so every part of the card is on the page.
vi.mock('@/content/spotlight', () => ({
    spotlight: [
        {
            slug: 'lily',
            name: 'Lily',
            kind: 'pet',
            summary: 'My golden retriever.',
            description: ['First paragraph.', 'Second paragraph.'],
            facts: [{ label: 'Breed', value: 'Golden retriever' }],
            photos: [
                {
                    image: photo('one'),
                    alt: 'Lily on the porch',
                    caption: 'Summer',
                },
                { image: photo('two'), alt: 'Lily in the snow' },
            ],
            links: [
                {
                    label: 'Lily on Instagram',
                    href: 'https://www.instagram.com/lily/',
                    kind: 'instagram',
                },
                {
                    label: 'A walk with Lily',
                    href: '/writing/a-walk',
                    kind: 'article',
                },
            ],
        },
        {
            slug: 'next',
            name: 'Next',
            kind: 'pet',
            summary: 'Without photos.',
            description: [],
            facts: [],
            photos: [],
            links: [],
        },
    ],
}));

import Spotlight from '../page';

describe('the Spotlight page (#206)', () => {
    it('has one page heading and an entry per subject, labelled by name', () => {
        render(<Spotlight />);
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen
                .getAllByRole('article')
                .map((a) => a.getAttribute('aria-labelledby')),
        ).toEqual(['lily-name', 'next-name']);
        expect(screen.getByRole('article', { name: 'Lily' })).toHaveAttribute(
            'id',
            'lily',
        );
    });

    it('shows the photos with their alt text, the facts and the description', () => {
        render(<Spotlight />);
        const lily = screen.getByRole('article', { name: 'Lily' });
        expect(
            within(lily).getByAltText('Lily on the porch'),
        ).toBeInTheDocument();
        expect(
            within(lily).getByAltText('Lily in the snow'),
        ).toBeInTheDocument();
        expect(within(lily).getByText('Summer')).toBeInTheDocument();
        expect(within(lily).getByText('Breed').nextSibling).toHaveTextContent(
            'Golden retriever',
        );
        expect(within(lily).getByText('Second paragraph.')).toBeInTheDocument();
    });

    it('links out safely, and within the site plainly', () => {
        render(<Spotlight />);
        const links = within(
            screen.getByRole('list', { name: 'Lily elsewhere' }),
        );
        const outside = links.getByRole('link', { name: /Lily on Instagram/ });
        expect(outside).toHaveAttribute(
            'href',
            'https://www.instagram.com/lily/',
        );
        expect(outside).toHaveAttribute('rel', 'noopener noreferrer');
        const inside = links.getByRole('link', { name: 'A walk with Lily' });
        expect(inside).toHaveAttribute('href', '/writing/a-walk');
        expect(inside).not.toHaveAttribute('rel');
    });

    it('leaves out the parts an entry doesn’t have', () => {
        render(<Spotlight />);
        const next = screen.getByRole('article', { name: 'Next' });
        expect(within(next).queryByRole('img')).toBeNull();
        expect(within(next).queryByRole('list')).toBeNull();
    });

    it('has no accessibility violations', async () => {
        const { container } = render(<Spotlight />);
        expect((await axe(container)).violations).toHaveLength(0);
    });
});
