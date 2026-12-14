import type { SpotlightEntry } from '@/lib/spotlight';

/**
 * The Spotlight entries (#206), in page order. Pets first: the pilot.
 *
 * Adding one:
 * - Photos go next to this file (`./lily/…`) as static imports, each with alt
 *   text saying what it shows.
 * - Links are `https://` or a path on this site (`/writing/<slug>`).
 * - **A person** appears only after they've seen and approved their entry.
 *   Record the date in `approvedOn`, and say in the PR that approval was given.
 *   They can ask for changes or removal at any time; removal is immediate.
 *   Publish only what they've published themselves, with no contact details
 *   beyond links they choose.
 *
 * `src/lib/__tests__/spotlight.test.ts` holds these entries to the rules.
 */
export const spotlight: SpotlightEntry[] = [
    {
        slug: 'lily',
        name: 'Lily',
        kind: 'pet',
        summary: 'My golden retriever.',
        description: [],
        facts: [{ label: 'Breed', value: 'Golden retriever' }],
        photos: [],
        links: [],
    },
];
