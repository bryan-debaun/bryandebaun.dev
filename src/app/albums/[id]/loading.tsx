import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While an album's page loads (#205). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the album">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
