'use client';

import type {
    ContentCreator,
    CreateContentCreatorRequest,
    UpdateContentCreatorRequest,
} from '@bryandebaun/mcp-client';
import CatalogTable, { type CatalogKind } from './CatalogTable';
import { toRequestBody, type FieldSpec } from './CatalogForm';
import { externalLinkColumn, titleColumn } from './columns';
import { catalogClient } from '@/lib/catalog/client';

type CreatorUpdate = Omit<UpdateContentCreatorRequest, 'id'>;

const href = (c: ContentCreator) => `/creators/${c.id}`;

// Creators are people and channels, not works: no status and no rating.
const fields: FieldSpec[] = [
    { type: 'text', name: 'name', label: 'Name', required: true },
    { type: 'url', name: 'website', label: 'Website' },
    { type: 'textarea', name: 'description', label: 'Description' },
];

export const creatorKind: CatalogKind<
    ContentCreator,
    CreateContentCreatorRequest,
    CreatorUpdate
> = {
    key: 'creators',
    noun: 'Creator',
    caption: 'Creators list',
    client: catalogClient<
        ContentCreator,
        CreateContentCreatorRequest,
        CreatorUpdate
    >({ path: 'creators', listKey: 'creators' }),
    href,
    label: (c) => c.name,
    columns: [
        titleColumn<ContentCreator>('name', 'Name', href),
        externalLinkColumn<ContentCreator>('website', 'Website'),
    ],
    fields,
    toCreate: async (v) =>
        ({
            ...toRequestBody(fields, v, 'create'),
            // Required: the form will not submit without it.
            name: String(v.name).trim(),
        }) as CreateContentCreatorRequest,
    toUpdate: async (v) => toRequestBody(fields, v, 'edit') as CreatorUpdate,
};

type Props = { creators?: ContentCreator[]; isAdmin?: boolean };

export function CreatorsTable({ creators, isAdmin }: Props) {
    return (
        <CatalogTable kind={creatorKind} items={creators} isAdmin={isAdmin} />
    );
}
