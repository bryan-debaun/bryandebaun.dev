import {
    LoadingRegion,
    Line,
    TableSkeleton,
    TabsSkeleton,
} from '@/components/loading/Loading';

/** While the admin loads (#200): its heading, nav and a list. */
export default function Loading() {
    return (
        <div className="p-6">
            <h1 className="mb-6 text-2xl font-semibold">Admin</h1>
            <LoadingRegion label="Loading the admin">
                <Line className="mb-6 h-9 w-full max-w-md" />
                <TabsSkeleton />
                <div className="mt-6">
                    <TableSkeleton />
                </div>
            </LoadingRegion>
        </div>
    );
}
