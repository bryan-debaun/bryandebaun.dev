import { ArticleSkeleton, LoadingRegion } from '@/components/loading/Loading';

/** While an article loads (#200). */
export default function Loading() {
    return (
        <LoadingRegion label="Loading the article">
            <ArticleSkeleton />
        </LoadingRegion>
    );
}
