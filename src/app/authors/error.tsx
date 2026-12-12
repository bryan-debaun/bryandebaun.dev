'use client';

// Error boundary for /authors and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function AuthorsError(props: RouteErrorProps) {
    return <DataLoadError title="Authors" subject="the authors" {...props} />;
}
