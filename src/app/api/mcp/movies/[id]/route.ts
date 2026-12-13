import { getMovie } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-movie read for client components. */
export const GET = publicItemRoute(getMovie);
