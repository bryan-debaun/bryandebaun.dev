import {
    LoadingRegion,
    TableSkeleton,
    TabsSkeleton,
} from '@/components/loading/Loading';
import MediaIntro from './MediaIntro';

/** While the library loads (#200): the real heading, then its shape. */
export default function Loading() {
    return (
        <div className="pb-8 pt-4 md:pt-10">
            <MediaIntro />
            <LoadingRegion label="Loading the media library">
                <TabsSkeleton />
                <div className="mt-6">
                    <TableSkeleton />
                </div>
            </LoadingRegion>
        </div>
    );
}
