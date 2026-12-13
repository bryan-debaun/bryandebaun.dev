import { getAuthor } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-author read for client components. */
export const GET = publicItemRoute(getAuthor);
