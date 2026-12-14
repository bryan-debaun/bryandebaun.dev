import { getArtist } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-artist read for client components. */
export const GET = publicItemRoute(getArtist);
