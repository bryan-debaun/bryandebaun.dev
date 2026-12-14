import AdminNav from '@/components/admin/AdminNav';
import { LoadingRegion } from '@/components/loading/Loading';

/**
 * An admin page while it loads (#200): the real heading and tabs, with the
 * clicked tab already marked, and a placeholder for the page's body.
 */
export default function AdminLoading({
    label,
    children,
}: {
    /** What is loading, for screen readers. */
    label: string;
    children: React.ReactNode;
}) {
    return (
        <main className="p-6">
            <h1 className="mb-6 text-2xl font-semibold">Admin</h1>
            <AdminNav />
            <LoadingRegion label={label}>{children}</LoadingRegion>
        </main>
    );
}
