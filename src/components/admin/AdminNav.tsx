'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Admin section navigation rendered as a pill/tab bar at the top of each admin
 * page, so an admin can move between the Library, Articles, Bets, and Users. The pill
 * matching the current route is highlighted (`aria-current="page"`).
 */
const TABS: ReadonlyArray<{
    href: string;
    label: string;
    isActive: (pathname: string) => boolean;
}> = [
    { href: '/admin', label: 'Library', isActive: (p) => p === '/admin' },
    {
        href: '/admin/articles',
        label: 'Articles',
        isActive: (p) => p.startsWith('/admin/articles'),
    },
    {
        href: '/admin/bets',
        label: 'Bets',
        isActive: (p) => p.startsWith('/admin/bets'),
    },
    {
        href: '/admin/users',
        label: 'Users',
        isActive: (p) => p.startsWith('/admin/users'),
    },
    {
        href: '/admin/resume',
        label: 'Résumé',
        // Match the résumé editor without also matching `/admin/resume-requests`.
        isActive: (p) =>
            p === '/admin/resume' || p.startsWith('/admin/resume/'),
    },
    {
        href: '/admin/resume-requests',
        label: 'Résumé requests',
        isActive: (p) => p.startsWith('/admin/resume-requests'),
    },
];

export default function AdminNav() {
    const pathname = usePathname() ?? '';
    return (
        <nav aria-label="Admin sections" className="mb-6">
            <ul className="flex w-full items-center gap-1 rounded-full border border-border bg-surface-muted p-1">
                {TABS.map((tab) => {
                    const active = tab.isActive(pathname);
                    return (
                        <li key={tab.href} className="flex-1">
                            <Link
                                href={tab.href}
                                aria-current={active ? 'page' : undefined}
                                className={`flex w-full items-center justify-center rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
                                    active
                                        ? 'bg-primary text-primary-foreground shadow-sm'
                                        : 'text-muted-foreground hover:bg-accent-subtle hover:text-foreground'
                                }`}
                            >
                                {tab.label}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
