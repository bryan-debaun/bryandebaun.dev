'use client';

// Error boundary for /artists and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function ArtistsError(props: RouteErrorProps) {
    return <DataLoadError title="Artists" subject="the artists" {...props} />;
}
