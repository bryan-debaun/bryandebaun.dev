import { describe, expect, it, vi } from 'vitest';
import { idsByName } from '../client';

const people = (existing: { id: number; name: string }[]) => {
    let next = 100;
    return {
        list: vi.fn(async () => existing),
        create: vi.fn(async ({ name }: { name: string }) => ({
            id: next++,
            name,
        })),
        update: vi.fn(),
        remove: vi.fn(),
    };
};

describe('idsByName', () => {
    it('matches existing names ignoring case and space, creates the rest', async () => {
        const client = people([{ id: 4, name: 'Radiohead' }]);
        await expect(
            idsByName(client, [' radiohead ', 'Thom Yorke']),
        ).resolves.toEqual([4, 100]);
        expect(client.create).toHaveBeenCalledTimes(1);
        expect(client.create).toHaveBeenCalledWith({ name: 'Thom Yorke' });
    });

    it('asks nothing for no names', async () => {
        const client = people([]);
        await expect(idsByName(client, [])).resolves.toEqual([]);
        expect(client.list).not.toHaveBeenCalled();
    });
});
