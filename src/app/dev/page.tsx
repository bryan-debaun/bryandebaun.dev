import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

/**
 * /dev: a local-only staging page for UI experiments (#69). Add each
 * experiment as a section (components under `./_components`), and remove it
 * once the result has shipped. Production builds answer 404.
 */

export const metadata: Metadata = {
    title: 'Dev staging',
    robots: { index: false, follow: false },
};

export default function DevStagingPage() {
    if (process.env.NODE_ENV === 'production') notFound();

    return (
        <div className="py-10 space-y-12">
            <header>
                <h1 className="text-3xl font-semibold">Dev staging</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    A workbench for UI experiments, local only: production
                    builds answer 404.
                </p>
            </header>
            <p className="text-muted-foreground">
                No experiments right now. The last ones, the home page and the
                editorial About page, have shipped.
            </p>
        </div>
    );
}
