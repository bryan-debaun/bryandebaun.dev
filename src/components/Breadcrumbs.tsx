import ReturnLink from '@/components/ReturnLink';

export type Crumb = { label: string; href: string };

/** The trail to a catalog entry: Media, then its tab (#196). */
export function mediaTrail(tab: string, label: string): Crumb[] {
    return [
        { label: 'Media', href: '/media' },
        { label, href: `/media?tab=${encodeURIComponent(tab)}` },
    ];
}

/**
 * Where this page sits on the site, and the way back up (#196). Each crumb is
 * a {@link ReturnLink}, so going up to the list you came from restores it as
 * you left it. The last item is this page and is not a link.
 */
export default function Breadcrumbs({
    trail,
    current,
}: {
    trail: Crumb[];
    current: string;
}) {
    return (
        <nav aria-label="Breadcrumb" className="mb-4">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                {trail.map((crumb) => (
                    <li key={crumb.href} className="flex items-center gap-2">
                        <ReturnLink
                            href={crumb.href}
                            className="rounded-sm hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            {crumb.label}
                        </ReturnLink>
                        <span aria-hidden="true">/</span>
                    </li>
                ))}
                <li
                    aria-current="page"
                    className="min-w-0 truncate text-foreground"
                >
                    {current}
                </li>
            </ol>
        </nav>
    );
}
