import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CatalogClient } from './client';

export type CatalogItem = { id: number };

/** How long server-rendered items count as fresh before a background refetch. */
const STALE_MS = 60_000;

/**
 * One catalog kind's list and its admin writes (#170).
 *
 * Seeded with the server-rendered items, so the first paint needs no fetch.
 * Deleting is optimistic: the row goes at once and comes back if the server
 * refuses. Create and update are not: they wait for the server, then refetch
 * the list, so what the table shows is always what the server holds.
 */
export function useCatalog<T extends CatalogItem, C, U>(
    key: string,
    client: CatalogClient<T, C, U>,
    initialItems?: T[],
) {
    const qc = useQueryClient();
    const queryKey = ['catalog', key];

    const query = useQuery({
        queryKey,
        queryFn: () => client.list(),
        initialData: initialItems,
        staleTime: STALE_MS,
    });

    // Returning the promise holds each mutation open until the refetch lands.
    const refetch = () => qc.invalidateQueries({ queryKey });

    const create = useMutation({
        mutationFn: (body: C) => client.create(body),
        onSuccess: refetch,
    });

    const update = useMutation({
        mutationFn: ({ id, body }: { id: number; body: U }) =>
            client.update(id, body),
        onSuccess: refetch,
    });

    const remove = useMutation({
        mutationFn: (id: number) => client.remove(id),
        onMutate: async (id) => {
            await qc.cancelQueries({ queryKey });
            const previous = qc.getQueryData<T[]>(queryKey);
            qc.setQueryData<T[]>(queryKey, (old) =>
                old?.filter((item) => item.id !== id),
            );
            return { previous };
        },
        onError: (_err, _id, context) => {
            if (context?.previous) qc.setQueryData(queryKey, context.previous);
        },
        onSettled: refetch,
    });

    return {
        items: query.data ?? [],
        create: (body: C) => create.mutateAsync(body),
        update: (id: number, body: U) => update.mutateAsync({ id, body }),
        remove: (id: number) => remove.mutate(id),
        /** Set when the last delete failed (the row has been put back). */
        removeError: remove.error,
    };
}
