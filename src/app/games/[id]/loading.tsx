import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While a game's page loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the game">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
