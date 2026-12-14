import { DetailSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While a book's page loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the book">
            <DetailSkeleton />
        </LoadingRegion>
    );
}
