import AdminLoading from '@/components/admin/AdminLoading';
import { TableSkeleton } from '@/components/loading/Loading';

/** While this admin page loads (#200). */
export default function Loading() {
    return (
        <AdminLoading label="Loading the résumé requests">
            <TableSkeleton rows={5} />
        </AdminLoading>
    );
}
