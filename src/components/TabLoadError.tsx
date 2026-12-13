'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

/**
 * One tab's data couldn't be loaded, while the rest of the page could. "Try
 * again" re-renders the page on the server, keeping the open tab.
 */
export default function TabLoadError({ what }: { what: string }) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();

    return (
        <div role="alert" className="text-sm text-muted-foreground">
            <p>
                The {what} couldn&apos;t be loaded just now. The data service
                may be waking up.
            </p>
            <button
                type="button"
                onClick={() => startTransition(() => router.refresh())}
                disabled={pending}
                className="mt-3 font-medium text-accent hover:underline disabled:opacity-60"
            >
                {pending ? 'Trying again…' : 'Try again'}
            </button>
        </div>
    );
}
