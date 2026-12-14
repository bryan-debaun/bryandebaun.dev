import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While an artist's page loads (#205). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the artist">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
