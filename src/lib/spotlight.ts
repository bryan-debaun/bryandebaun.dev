import type { StaticImageData } from 'next/image';

/**
 * Spotlight (#206): the people (and pets) close to Bryan, and what makes
 * their work, or them, worth knowing. Entries are content files in
 * `src/content/spotlight/`, not database rows: there are few, they change
 * rarely, and for people the commit history records what each one approved.
 */

/** Where a link goes, for its label and icon. */
export type SpotlightLinkKind =
    | 'instagram'
    | 'tiktok'
    | 'youtube'
    | 'facebook'
    | 'article'
    | 'thesis'
    | 'website'
    | 'other';

export type SpotlightLink = {
    /** Link text that names what it is: "Lily on Instagram", a paper's title. */
    label: string;
    /** An `https://` URL, or a path on this site such as `/writing/<slug>`. */
    href: string;
    kind: SpotlightLinkKind;
};

export type SpotlightPhoto = {
    /** A static import, so Next sizes it and adds a blurred placeholder. */
    image: StaticImageData;
    /** What the photo shows. Required: these photos are the content. */
    alt: string;
    caption?: string;
};

export type SpotlightFact = { label: string; value: string };

export type SpotlightEntry = {
    /** The entry's anchor on the page (`/spotlight#lily`). */
    slug: string;
    /** As they want it shown. */
    name: string;
    kind: 'pet' | 'person';
    /** One line: who they are, or why their work matters, in Bryan's words. */
    summary: string;
    /** Paragraphs of plain text. */
    description: string[];
    /** Short facts shown as a list: "Breed: Golden retriever". */
    facts: SpotlightFact[];
    photos: SpotlightPhoto[];
    links: SpotlightLink[];
    /**
     * People only: the date (YYYY-MM-DD) they approved this entry's text.
     * Nobody appears without approving it (#206's ground rules).
     */
    approvedOn?: string;
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a link points off the site. */
export function isExternal(href: string): boolean {
    return href.startsWith('https://');
}

/**
 * What's wrong with the entries, one message per problem, so a test can hold
 * the real content to the rules: unique anchors, alt text on every photo,
 * only https or on-site links, and an approval date for every person.
 */
export function spotlightProblems(entries: SpotlightEntry[]): string[] {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const entry of entries) {
        const who = entry.slug || entry.name || '(unnamed)';
        if (!SLUG.test(entry.slug)) {
            problems.push(
                `${who}: slug must be lower-case words joined by hyphens`,
            );
        }
        if (seen.has(entry.slug)) problems.push(`${who}: slug is used twice`);
        seen.add(entry.slug);
        if (!entry.name.trim()) problems.push(`${who}: name is empty`);
        if (!entry.summary.trim()) problems.push(`${who}: summary is empty`);
        entry.photos.forEach((photo, i) => {
            if (!photo.alt.trim()) {
                problems.push(`${who}: photo ${i + 1} has no alt text`);
            }
        });
        for (const link of entry.links) {
            if (!link.label.trim()) {
                problems.push(`${who}: a link to ${link.href} has no label`);
            }
            const onSite =
                link.href.startsWith('/') && !link.href.startsWith('//');
            if (!isExternal(link.href) && !onSite) {
                problems.push(
                    `${who}: link ${link.href} must be https:// or a path on this site`,
                );
            }
        }
        if (entry.kind === 'person' && !DATE.test(entry.approvedOn ?? '')) {
            problems.push(
                `${who}: a person needs approvedOn (YYYY-MM-DD), the day they approved this text`,
            );
        }
    }
    return problems;
}
