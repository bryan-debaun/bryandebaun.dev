import { describe, expect, it } from 'vitest';
import { spotlight } from '@/content/spotlight';
import {
    isExternal,
    type SpotlightEntry,
    spotlightProblems,
} from '@/lib/spotlight';

const photo = {
    src: '/lily.jpg',
    width: 800,
    height: 1000,
    blurDataURL: 'data:,',
};

const entry = (over: Partial<SpotlightEntry> = {}): SpotlightEntry => ({
    slug: 'lily',
    name: 'Lily',
    kind: 'pet',
    summary: 'My golden retriever.',
    description: [],
    facts: [],
    photos: [],
    links: [],
    ...over,
});

describe('the Spotlight content (#206)', () => {
    it('follows the rules', () => {
        expect(spotlightProblems(spotlight)).toEqual([]);
    });

    it('starts with Lily', () => {
        expect(spotlight[0]).toMatchObject({ slug: 'lily', kind: 'pet' });
    });
});

describe('spotlightProblems', () => {
    it('passes a complete entry', () => {
        expect(
            spotlightProblems([
                entry({
                    photos: [{ image: photo, alt: 'Lily on the porch' }],
                    links: [
                        {
                            label: 'Lily on Instagram',
                            href: 'https://www.instagram.com/x/',
                            kind: 'instagram',
                        },
                        {
                            label: 'A walk with Lily',
                            href: '/writing/a-walk',
                            kind: 'article',
                        },
                    ],
                }),
            ]),
        ).toEqual([]);
    });

    it('needs alt text on every photo', () => {
        expect(
            spotlightProblems([
                entry({ photos: [{ image: photo, alt: ' ' }] }),
            ]),
        ).toEqual(['lily: photo 1 has no alt text']);
    });

    it('allows only https and on-site links', () => {
        const links = [
            'http://example.com',
            '//example.com',
            'javascript:alert(1)',
        ].map((href) => ({ label: 'x', href, kind: 'other' as const }));
        expect(spotlightProblems([entry({ links })])).toHaveLength(3);
    });

    it('needs unique, tidy slugs', () => {
        expect(spotlightProblems([entry(), entry()])).toContain(
            'lily: slug is used twice',
        );
        expect(spotlightProblems([entry({ slug: 'Lily Dog' })])[0]).toMatch(
            /hyphens/,
        );
    });

    it('needs a person’s approval date, and not a pet’s', () => {
        expect(spotlightProblems([entry({ kind: 'person' })])[0]).toMatch(
            /approvedOn/,
        );
        expect(
            spotlightProblems([
                entry({ kind: 'person', approvedOn: '2026-12-14' }),
            ]),
        ).toEqual([]);
    });

    it('tells outside links from on-site ones', () => {
        expect(isExternal('https://example.com')).toBe(true);
        expect(isExternal('/writing/x')).toBe(false);
    });
});
