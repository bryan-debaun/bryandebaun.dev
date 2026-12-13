'use client';

// Error boundary for /creators and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function CreatorsError(props: RouteErrorProps) {
    return <DataLoadError title="Creators" subject="the creators" {...props} />;
}
