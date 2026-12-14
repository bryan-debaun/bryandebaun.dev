import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While a author's page loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the author">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
