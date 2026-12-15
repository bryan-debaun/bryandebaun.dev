import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import type { SpotlightPhoto } from '@/lib/spotlight';
import PhotoCarousel from '../PhotoCarousel';

const photo = (name: string, caption?: string): SpotlightPhoto => ({
    image: {
        src: `/${name}.jpg`,
        width: 800,
        height: 1000,
        blurDataURL: 'data:,',
    },
    alt: `Lily ${name}`,
    caption,
});

const three = [photo('porch', 'Summer'), photo('snow'), photo('couch')];

function position() {
    return screen.getByText(/^Photo \d of \d$/).textContent;
}

describe('PhotoCarousel (#206)', () => {
    it('is a labelled carousel of numbered slides, every photo with its alt text', () => {
        render(<PhotoCarousel photos={three} name="Lily" />);
        const carousel = screen.getByRole('region', { name: 'Photos of Lily' });
        expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');
        const slides = within(carousel).getAllByRole('group');
        expect(slides.map((s) => s.getAttribute('aria-label'))).toEqual([
            '1 of 3',
            '2 of 3',
            '3 of 3',
        ]);
        for (const name of ['porch', 'snow', 'couch']) {
            expect(screen.getByAltText(`Lily ${name}`)).toBeInTheDocument();
        }
        expect(screen.getByText('Summer')).toBeInTheDocument();
    });

    it('steps with the buttons, which stop at either end', async () => {
        const user = userEvent.setup();
        render(<PhotoCarousel photos={three} name="Lily" />);
        const previous = screen.getByRole('button', { name: 'Previous photo' });
        const next = screen.getByRole('button', { name: 'Next photo' });

        expect(position()).toBe('Photo 1 of 3');
        expect(previous).toBeDisabled();

        await user.click(next);
        expect(position()).toBe('Photo 2 of 3');
        expect(previous).toBeEnabled();

        await user.click(next);
        expect(position()).toBe('Photo 3 of 3');
        expect(next).toBeDisabled();

        await user.click(previous);
        expect(position()).toBe('Photo 2 of 3');
    });

    it('jumps with the dots, marking the current one', async () => {
        const user = userEvent.setup();
        render(<PhotoCarousel photos={three} name="Lily" />);
        const third = screen.getByRole('button', { name: 'Show photo 3' });
        await user.click(third);
        expect(position()).toBe('Photo 3 of 3');
        expect(third).toHaveAttribute('aria-current', 'true');
        expect(
            screen.getByRole('button', { name: 'Show photo 1' }),
        ).not.toHaveAttribute('aria-current');
    });

    it('moves with the arrow keys, Home and End when the track has focus', () => {
        render(<PhotoCarousel photos={three} name="Lily" />);
        const track = screen.getAllByRole('group')[0].parentElement as Element;
        expect(track).toHaveAttribute('tabindex', '0');

        fireEvent.keyDown(track, { key: 'ArrowRight' });
        expect(position()).toBe('Photo 2 of 3');
        fireEvent.keyDown(track, { key: 'End' });
        expect(position()).toBe('Photo 3 of 3');
        fireEvent.keyDown(track, { key: 'ArrowRight' });
        expect(position()).toBe('Photo 3 of 3');
        fireEvent.keyDown(track, { key: 'Home' });
        expect(position()).toBe('Photo 1 of 3');
        fireEvent.keyDown(track, { key: 'ArrowLeft' });
        expect(position()).toBe('Photo 1 of 3');
    });

    it('follows swipes, but a second click mid-glide steps on from where it was going', () => {
        render(<PhotoCarousel photos={three} name="Lily" />);
        const track = screen.getAllByRole('group')[0].parentElement as Element;
        Object.defineProperty(track, 'clientWidth', { value: 400 });
        const scrollTo = (left: number) => {
            Object.defineProperty(track, 'scrollLeft', {
                value: left,
                configurable: true,
            });
            fireEvent.scroll(track);
        };
        const next = screen.getByRole('button', { name: 'Next photo' });

        // A swipe moves it directly.
        scrollTo(400);
        expect(position()).toBe('Photo 2 of 3');
        scrollTo(0);
        expect(position()).toBe('Photo 1 of 3');

        // Clicked toward photo 2; the glide is still over photo 1.
        fireEvent.click(next);
        scrollTo(120);
        expect(position()).toBe('Photo 2 of 3');
        fireEvent.click(next);
        expect(position()).toBe('Photo 3 of 3');

        // A swipe that takes over mid-glide wins once scrolling ends.
        scrollTo(400);
        fireEvent(track, new Event('scrollend'));
        expect(position()).toBe('Photo 2 of 3');
    });

    it('shows a single photo plainly, with no controls', () => {
        render(<PhotoCarousel photos={[photo('porch')]} name="Lily" />);
        expect(screen.getByAltText('Lily porch')).toBeInTheDocument();
        expect(screen.queryByRole('region')).toBeNull();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('renders nothing without photos', () => {
        const { container } = render(<PhotoCarousel photos={[]} name="Lily" />);
        expect(container).toBeEmptyDOMElement();
    });

    it('has no accessibility violations', async () => {
        const { container } = render(
            <PhotoCarousel photos={three} name="Lily" />,
        );
        expect((await axe(container)).violations).toHaveLength(0);
    });
});
