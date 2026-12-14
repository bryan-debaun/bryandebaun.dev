import AdminLoading from '@/components/admin/AdminLoading';
import { FormSkeleton } from '@/components/loading/Loading';

/** While this admin page loads (#200). */
export default function Loading() {
    return (
        <AdminLoading label="Loading the article editor">
            <FormSkeleton />
        </AdminLoading>
    );
}
