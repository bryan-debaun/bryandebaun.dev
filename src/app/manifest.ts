import type { MetadataRoute } from 'next';

/**
 * Web app manifest, served at /manifest.webmanifest. The icons are generated
 * from brand/wolf.svg by `pnpm icons:generate` (#69).
 */
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Bryan DeBaun',
        short_name: 'BAD',
        description: 'Personal portfolio and blog of Bryan DeBaun',
        start_url: '/',
        display: 'standalone',
        background_color: '#f9faff',
        theme_color: '#f9faff',
        icons: [
            {
                src: '/icons/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icons/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icons/icon-maskable-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
    };
}
