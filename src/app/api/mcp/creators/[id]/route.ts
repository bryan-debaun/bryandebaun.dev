import { getContentCreator } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-creator read for client components. */
export const GET = publicItemRoute(getContentCreator);
