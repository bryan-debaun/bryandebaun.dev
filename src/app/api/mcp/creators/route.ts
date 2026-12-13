import { listContentCreators } from '@/lib/catalog/server';
import { publicListRoute } from '@/lib/catalog/routes';

/** Public creator list for client components; same body the MCP server sends. */
export const GET = publicListRoute(listContentCreators);
