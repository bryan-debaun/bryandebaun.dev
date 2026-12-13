'use client';

// Error boundary for /games and its child routes: an MCP outage renders this
// instead of an empty page (issue #164).
import DataLoadError, {
    type RouteErrorProps,
} from '@/components/DataLoadError';

export default function GamesError(props: RouteErrorProps) {
    return <DataLoadError title="Games" subject="the games" {...props} />;
}
