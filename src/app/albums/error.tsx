'use client';

// Error boundary for /albums and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function AlbumsError(props: RouteErrorProps) {
    return <DataLoadError title="Albums" subject="the albums" {...props} />;
}
