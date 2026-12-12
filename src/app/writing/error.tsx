'use client';

// Error boundary for /writing and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function WritingError(props: RouteErrorProps) {
    return <DataLoadError title="Writing" subject="the writing" {...props} />;
}
