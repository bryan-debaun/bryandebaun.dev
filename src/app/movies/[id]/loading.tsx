import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While a movie's page loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the movie">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
