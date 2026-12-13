import { getVideoGame } from '@/lib/catalog/server';
import { publicItemRoute } from '@/lib/catalog/routes';

/** Public single-game read for client components. */
export const GET = publicItemRoute(getVideoGame);
