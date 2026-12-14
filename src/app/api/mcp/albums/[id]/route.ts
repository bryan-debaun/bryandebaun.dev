import { getAlbum } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-album read for client components. */
export const GET = publicItemRoute(getAlbum);
