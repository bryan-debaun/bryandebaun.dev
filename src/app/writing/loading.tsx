import {
    CardGridSkeleton,
    LoadingRegion,
    Line,
} from '@/components/loading/Loading';

/** While the writing list loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the writing">
            <Line className="mb-6 h-7 w-64" />
            <CardGridSkeleton />
        </LoadingRegion>
    );
}
