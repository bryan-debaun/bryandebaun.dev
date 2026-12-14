import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While a creator's page loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the creator">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
