'use client';

// Error boundary for /admin and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function AdminError(props: RouteErrorProps) {
    return <DataLoadError title="Admin" subject="the admin data" {...props} />;
}
