'use client';

// Error boundary for /resume and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function ResumeError(props: RouteErrorProps) {
    return <DataLoadError title="Résumé" subject="the résumé" {...props} />;
}
