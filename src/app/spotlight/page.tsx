import type { Metadata } from 'next';
import SpotlightCard from '@/components/spotlight/SpotlightCard';
import { spotlight } from '@/content/spotlight';

export const metadata: Metadata = {
    title: 'Spotlight | Bryan DeBaun',
    description:
        "People (and pets) Bryan DeBaun thinks are cool, and the things they've done. First up: Lily, his golden retriever.",
};

export default function Spotlight() {
    return (
        <div className="space-y-14 pb-8 pt-4 md:pt-10">
            <header>
                <h1 className="eyebrow font-normal leading-normal">
                    Spotlight
                </h1>
                <p className="mt-6 max-w-3xl text-[clamp(1.35rem,2.6vw,1.9rem)] font-medium leading-snug tracking-tight">
                    People (and pets) I think are cool, and the things
                    they&apos;ve done.
                </p>
            </header>

            <div className="space-y-10">
                {spotlight.map((entry, i) => (
                    <SpotlightCard
                        key={entry.slug}
                        entry={entry}
                        priority={i === 0}
                    />
                ))}
            </div>
        </div>
    );
}
