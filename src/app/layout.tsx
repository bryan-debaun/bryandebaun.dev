import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import WolfMark from '../components/brand/WolfMark';
import Header from '../components/Header';
import NavigationTracker from '../components/NavigationTracker';
import NavigationWatcher from '../components/NavigationWatcher';
import Providers from '../components/Providers';
import { themeInitScript } from '../lib/theme';
import './globals.css';

// Geist for everything, Geist Mono for code and metadata (#69). The variables
// feed Tailwind's --font-sans / --font-mono in globals.css.
const geist = Geist({
    variable: '--font-geist',
    subsets: ['latin'],
    display: 'swap',
});
const geistMono = Geist_Mono({
    variable: '--font-geist-mono',
    subsets: ['latin'],
    display: 'swap',
});

export const metadata: Metadata = {
    title: 'Bryan DeBaun | Software Engineer',
    description: 'Personal portfolio and blog of Bryan DeBaun',
    metadataBase: new URL('https://bryandebaun.dev'),
    // Icons and the web manifest come from the file conventions in this
    // folder (icon.svg, favicon.ico, apple-icon.png, manifest.ts), all
    // generated from brand/wolf.svg; the social card from opengraph-image.tsx.
    openGraph: {
        title: 'Bryan DeBaun | Software Engineer',
        description: 'Personal portfolio for Bryan DeBaun',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Bryan DeBaun | Software Engineer',
        description: 'Personal portfolio for Bryan DeBaun',
    },
};

// theme-color for mobile browser chrome, light/dark aware.
// Migrated from the former src/app/head.tsx <meta name="theme-color"> tags.
export const viewport: Viewport = {
    themeColor: [
        { media: '(prefers-color-scheme: light)', color: '#f9faff' },
        { media: '(prefers-color-scheme: dark)', color: '#04081a' },
    ],
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                {/* Blocking, pre-paint theme script — sets the `dark`/`light`
                    class on <html> before first paint to avoid a flash of the
                    wrong theme (FOUC). Its precedence mirrors `resolveIsDark`
                    in src/lib/theme.ts; the toggle reads the class it sets. */}
                <script
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: required to run a synchronous, render-blocking theme script before hydration
                    dangerouslySetInnerHTML={{ __html: themeInitScript }}
                />
            </head>
            <body
                className={`${geist.variable} ${geistMono.variable} min-h-screen`}
            >
                <Providers>
                    <NavigationTracker />
                    {/* Reads the query, so it needs its own boundary: without
                        one, every static page would render on the client. */}
                    <Suspense fallback={null}>
                        <NavigationWatcher />
                    </Suspense>
                    <Header />
                    <main className="mx-auto max-w-5xl px-6 pt-10 pb-16">
                        {children}
                    </main>
                </Providers>
                <footer className="site-footer mx-auto max-w-5xl px-6 py-8 text-sm">
                    <div className="flex items-center gap-3 justify-center md:justify-start">
                        <div className="inline-flex items-center gap-3 whitespace-nowrap text-center md:text-left">
                            <span>
                                © {new Date().getFullYear()}{' '}
                                <span className="font-semibold">
                                    Bryan DeBaun
                                </span>
                            </span>
                            <WolfMark className="h-5 w-auto" />
                        </div>
                    </div>
                </footer>
            </body>
        </html>
    );
}
