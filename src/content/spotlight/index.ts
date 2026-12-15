import type { SpotlightEntry } from '@/lib/spotlight';
import lilyBall from './lily/ball.jpg';
import lilyBellyUp from './lily/belly-up.jpg';
import lilyCarRide from './lily/car-ride.jpg';
import lilyCouchNap from './lily/couch-nap.jpg';
import lilyPuppy from './lily/puppy.jpg';
import lilyPuppyAsleep from './lily/puppy-asleep.jpg';
import lilyUpsideDown from './lily/upside-down.jpg';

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
        summary: 'My golden retriever, and my shadow.',
        description: [
            "I got Lily as a puppy, and she's been my goofy partner-in-crime ever since. What she lacks in athleticism, she makes up for in cuddles and quirkiness.",
            "She loves people, though big groups overwhelm her, and she wouldn't dream of leaving my side.",
            "I love her with all my heart. She's the highlight of most of my days.",
        ],
        facts: [
            { label: 'Breed', value: 'Golden retriever' },
            { label: 'Born', value: 'February 2, 2023' },
            { label: 'Afraid of', value: 'Wheels' },
        ],
        photos: [
            {
                image: lilyCarRide,
                alt: 'Lily in an orange harness, grinning with her tongue out in the front seat of a car.',
            },
            {
                image: lilyPuppy,
                alt: 'Lily as a fluffy puppy, sitting on the carpet beside a blue armchair with the tip of her tongue out.',
            },
            {
                image: lilyPuppyAsleep,
                alt: 'Lily as a puppy, fast asleep on a seat cover in the back of a car.',
            },
            {
                image: lilyBall,
                alt: 'Lily up close, gazing into the camera with a purple tennis ball in her mouth, captioned "Ball retrieved".',
            },
            {
                image: lilyBellyUp,
                alt: 'Lily lying upside down on a rug, belly up, with her front paws in the air.',
            },
            {
                image: lilyUpsideDown,
                alt: 'Lily lying upside down on the couch, peering at the camera past her nose.',
            },
            {
                image: lilyCouchNap,
                alt: 'Lily asleep on a grey couch, face pressed into a cushion and one leg dangling off the edge.',
            },
        ],
        links: [],
    },
];
