import { getBook } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-book read for client components. */
export const GET = publicItemRoute(getBook);
