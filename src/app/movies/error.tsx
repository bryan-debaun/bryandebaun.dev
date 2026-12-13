'use client';

// Error boundary for /movies and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function MoviesError(props: RouteErrorProps) {
    return <DataLoadError title="Movies" subject="the movies" {...props} />;
}
