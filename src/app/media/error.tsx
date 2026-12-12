'use client';

// Error boundary for /media and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function MediaError(props: RouteErrorProps) {
    return (
        <DataLoadError title="Media" subject="the media library" {...props} />
    );
}
