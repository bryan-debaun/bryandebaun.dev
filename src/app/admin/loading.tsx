import AdminLoading from '@/components/admin/AdminLoading';
import { TableSkeleton, TabsSkeleton } from '@/components/loading/Loading';

/** While the library admin loads (#200). */
export default function Loading() {
    return (
        <AdminLoading label="Loading the library admin">
            <TabsSkeleton />
            <div className="mt-6">
                <TableSkeleton />
            </div>
        </AdminLoading>
    );
}
