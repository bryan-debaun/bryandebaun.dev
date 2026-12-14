import { listAlbums } from '@/lib/catalog/server';
import { publicListRoute } from '@/lib/catalog/routes';

/** Public album list for client components; same body the MCP server sends. */
export const GET = publicListRoute(() => listAlbums());
