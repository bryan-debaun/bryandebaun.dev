'use client';

// Error boundary for /books and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function BooksError(props: RouteErrorProps) {
    return <DataLoadError title="Books" subject="the books" {...props} />;
}
