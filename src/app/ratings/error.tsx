'use client';

// Error boundary for /ratings and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function RatingsError(props: RouteErrorProps) {
    return (
        <DataLoadError title="My Ratings" subject="the ratings" {...props} />
    );
}
