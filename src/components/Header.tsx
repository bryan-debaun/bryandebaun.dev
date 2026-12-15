'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import DarkModeToggle from './DarkModeToggle';
import SectionNav from './SectionNav';
import WolfMark from './brand/WolfMark';
import { AuthContext } from '@/lib/auth';
import { loginHref, registerHref } from '@/lib/return-to';
import { useNavigationPending } from '@/lib/navigation-pending';

const NAV = [
    { href: '/about', label: 'About' },
    { href: '/projects', label: 'Projects' },
    { href: '/media', label: 'Media' },
    { href: '/writing', label: 'Writing' },
    { href: '/spotlight', label: 'Spotlight' },
];

/** A section is current on its own page and on anything beneath it. */
function isCurrent(pathname: string | null, href: string) {
    if (!pathname) return false;
    return pathname === href || pathname.startsWith(`${href}/`);
}

function AuthStatus() {
    const { user, logout, isAuthenticated } = useContext(AuthContext);
    const [busy, setBusy] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const router = useRouter();
    // Signing in from a page comes back to it (#196).
    const pathname = usePathname();

    // Close dropdown when clicking outside
    useEffect(() => {
        if (!dropdownOpen) return;

        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (!target.closest('.account-dropdown')) {
                setDropdownOpen(false);
            }
        };

        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setDropdownOpen(false);
            }
        };

        document.addEventListener('click', handleClickOutside);
        document.addEventListener('keydown', handleEscape);

        return () => {
            document.removeEventListener('click', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [dropdownOpen]);

    const onLogout = async () => {
        setBusy(true);
        setDropdownOpen(false);
        try {
            await logout();
            router.push('/login');
        } finally {
            setBusy(false);
        }
    };

    if (!isAuthenticated) {
        return (
            <div className="auth-status flex items-center gap-1">
                <Link href={loginHref(pathname)} className="site-nav-link">
                    Sign in
                </Link>
                <Link href={registerHref(pathname)} className="site-register">
                    Register
                </Link>
            </div>
        );
    }

    const item =
        'block w-full px-4 py-2 text-left text-sm text-foreground no-underline hover:bg-accent-subtle cursor-pointer';

    return (
        <div className="auth-status relative account-dropdown">
            <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="site-nav-link site-nav-link--plain cursor-pointer"
                aria-expanded={dropdownOpen}
                aria-haspopup="true"
            >
                {user?.email || 'Account'}
            </button>

            {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 bg-surface border border-border rounded-lg shadow-lg py-1 z-50 flex flex-col text-foreground">
                    <Link
                        href="/account"
                        className={item}
                        onClick={() => setDropdownOpen(false)}
                    >
                        Account
                    </Link>
                    {user?.isAdmin && (
                        <Link
                            href="/admin"
                            className={item}
                            onClick={() => setDropdownOpen(false)}
                        >
                            Admin
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={onLogout}
                        disabled={busy}
                        className={`${item} disabled:opacity-50 disabled:cursor-default`}
                    >
                        {busy ? 'Signing out…' : 'Sign out'}
                    </button>
                </div>
            )}
        </div>
    );
}

export default function Header() {
    const [open, setOpen] = useState(false);
    // The wolf blinks and twitches while a page loads (#200).
    const loading = useNavigationPending();
    const pathname = usePathname();
    const current =
        NAV.find(({ href }) => isCurrent(pathname, href))?.href ?? null;
    const menuId = 'mobile-nav';
    const toggleId = 'mobile-nav-toggle';

    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (e.key === 'Escape') setOpen(false);
        }
        if (open) document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open]);

    // Whether the menu has been open, so closing can return focus to the
    // toggle without the first render stealing focus on every page load.
    const wasOpen = useRef(false);

    useEffect(() => {
        // When opening the mobile menu, move focus to the first menu item.
        // When closing, return focus to the toggle button.
        if (open) {
            wasOpen.current = true;
            requestAnimationFrame(() => {
                const first = document.getElementById(
                    'mobile-nav-about',
                ) as HTMLElement | null;
                first?.focus();
            });
        } else if (wasOpen.current) {
            requestAnimationFrame(() => {
                const toggle = document.getElementById(
                    toggleId,
                ) as HTMLElement | null;
                toggle?.focus();
            });
        }
    }, [open]);

    return (
        <header className="site-header border-b sticky top-0 z-10">
            <div className="mx-auto flex h-14 max-w-5xl items-center justify-between pl-6 pr-3 md:h-16 md:px-6">
                <Link
                    href="/"
                    className="site-brand inline-flex items-center gap-2.5"
                    aria-label="BAD: Bryan DeBaun, home"
                >
                    <WolfMark className="h-7 w-auto md:h-8" busy={loading} />
                    <span>BAD</span>
                </Link>

                {/* Desktop nav: sections, then theme + account. */}
                <nav
                    aria-label="Main"
                    className="hidden md:flex site-nav items-center gap-1"
                >
                    <SectionNav items={NAV} current={current} />
                    <DarkModeToggle />
                    <AuthStatus />
                </nav>

                {/* Mobile controls */}
                <div className="md:hidden flex items-center">
                    <DarkModeToggle />
                    <button
                        id={toggleId}
                        type="button"
                        aria-controls={menuId}
                        aria-expanded={open}
                        onClick={() => setOpen((s) => !s)}
                        className="grid h-11 w-11 place-items-center rounded-full cursor-pointer text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={
                            open ? 'Close navigation' : 'Open navigation'
                        }
                    >
                        <svg
                            className="w-6 h-6"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                        >
                            {open ? (
                                <path
                                    d="M6 18L18 6M6 6l12 12"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            ) : (
                                <path
                                    d="M4 7h16M4 12h16M4 17h16"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            )}
                        </svg>
                    </button>
                </div>
            </div>

            {/* Mobile menu (collapsible) */}
            <div
                id={menuId}
                className={`md:hidden border-t ${open ? 'block' : 'hidden'}`}
                role="menu"
                aria-labelledby={toggleId}
                aria-hidden={!open}
            >
                <div className="site-menu px-6 py-3 space-y-1 flex flex-col items-center site-nav">
                    {NAV.map(({ href, label }) => (
                        <Link
                            key={href}
                            href={href}
                            id={`mobile-nav-${label.toLowerCase()}`}
                            className="site-nav-link h-11"
                            role="menuitem"
                            aria-current={href === current ? 'page' : undefined}
                            onClick={() => setOpen(false)}
                        >
                            {label}
                        </Link>
                    ))}
                    <AuthStatus />
                </div>
            </div>
        </header>
    );
}
