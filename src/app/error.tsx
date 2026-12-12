'use client';

// Catch-all error boundary below the root layout (header and footer stay).
// Route segments that read MCP data have their own, more specific boundary.
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function RootError(props: RouteErrorProps) {
    return (
        <DataLoadError
            title="Something went wrong"
            subject="this page"
            {...props}
        />
    );
}
