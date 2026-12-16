import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import Breadcrumbs from '@/components/Breadcrumbs';
import { translateText } from '@/lib/lumisona/translate';
import LumisonaWriter from './LumisonaWriter';

export const metadata: Metadata = {
    title: 'Lumisona | Bryan DeBaun',
    description:
        'An invented ink script. Type some English and see it written, in plain ink or in color.',
};

const lumisona = localFont({
    src: '../../../node_modules/@bryandebaun/lumisona/dist/Lumisona-Regular.woff2',
    display: 'swap',
    // Latin metrics say nothing about this font's shapes.
    adjustFontFallback: false,
    preload: false,
});

/** The notice the dictionary's license asks for. Read at build time: this page is static. */
const dictionaryLicense = readFileSync(
    path.join(
        process.cwd(),
        'node_modules/@bryandebaun/lumisona/data/CMUDICT-LICENSE',
    ),
    'utf8',
).trim();

/** Shows a lot at once: the click, the drawn-in g, all three vowel heights, two moons and a mark above the line. */
const FIRST_TEXT = 'hieroglyph';

const READING: { part: string; text: string }[] = [
    {
        part: 'The line',
        text: 'It carries the whole word. It arches for vowels said at the front of the mouth, sags for vowels said at the back, and runs straight for the ones between.',
    },
    {
        part: 'The brush marks',
        text: 'Each one is a consonant. Most hang from the line, but one that closes a syllable usually stands above it, mirrored.',
    },
    {
        part: 'The dots',
        text: 'Each one is a vowel. It sits above the line, on it, or below it, depending on how high the tongue is.',
    },
    {
        part: 'The moons',
        text: 'They show tone. English has none, so here the moons mark stress: a full moon for the main one, a crescent for a lighter one.',
    },
    {
        part: 'The colors',
        text: 'They come from the vowels. Starting from the base color, front vowels turn it warmer and back vowels cooler.',
    },
];

export default function LumisonaPage() {
    return (
        <div className="space-y-14 pb-8 pt-4 md:pt-10">
            <header>
                <Breadcrumbs
                    trail={[{ label: 'Projects', href: '/projects' }]}
                    current="Lumisona"
                />
                <h1 className="eyebrow font-normal leading-normal">Lumisona</h1>
                <p className="mt-6 max-w-3xl text-[clamp(1.35rem,2.6vw,1.9rem)] font-medium leading-snug tracking-tight">
                    An invented script, drawn with a brush. Type some English to
                    see it written.
                </p>
                <p className="lead mt-4 max-w-2xl">
                    The script writes sounds, not letters, and it has its own
                    set of them. So words change a little on the way in.
                </p>
            </header>

            <LumisonaWriter
                first={{
                    text: FIRST_TEXT,
                    translation: translateText(FIRST_TEXT),
                }}
                typeClassName={lumisona.className}
            />

            <section aria-labelledby="reading-heading">
                <h2 id="reading-heading">How to read it</h2>
                <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                    {READING.map(({ part, text }) => (
                        <div key={part}>
                            <dt className="font-semibold">{part}</dt>
                            <dd className="m-0 mt-1 text-muted-foreground">
                                {text}
                            </dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section
                aria-labelledby="credits-heading"
                className="text-sm text-muted-foreground"
            >
                <h2 id="credits-heading" className="text-lg">
                    Credits
                </h2>
                <p className="mt-2 max-w-2xl">
                    English pronunciations come from the{' '}
                    <a
                        href="http://www.speech.cs.cmu.edu/cgi-bin/cmudict"
                        className="text-accent underline"
                    >
                        CMU Pronouncing Dictionary
                    </a>
                    . The translator, the brush and the font are{' '}
                    <a
                        href="https://www.npmjs.com/package/@bryandebaun/lumisona"
                        className="text-accent underline"
                    >
                        on npm
                    </a>
                    . The font is under the SIL Open Font License 1.1. The voice
                    is built with{' '}
                    <a
                        href="https://github.com/espeak-ng/espeak-ng"
                        className="text-accent underline"
                    >
                        eSpeak NG
                    </a>{' '}
                    and, like it, is{' '}
                    <a
                        href="https://github.com/bryan-debaun/bryandebaun.dev/tree/main/voice"
                        className="text-accent underline"
                    >
                        open source
                    </a>{' '}
                    under the GPL 3.0.
                </p>
                <details className="mt-3">
                    <summary className="cursor-pointer py-2.5 font-medium">
                        Dictionary license
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap text-xs leading-relaxed">
                        {dictionaryLicense}
                    </pre>
                </details>
            </section>
        </div>
    );
}
