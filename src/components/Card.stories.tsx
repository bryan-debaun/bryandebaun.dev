import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import Card from './Card';

const meta = {
    title: 'Components/Card',
    component: Card,
    decorators: [
        (Story) => (
            <div className="max-w-sm">
                <Story />
            </div>
        ),
    ],
    args: {
        href: '/writing/example',
        title: 'Shipping a contract migration in five steps',
    },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TitleOnly: Story = {};

export const Article: Story = {
    args: {
        description:
            'Expand, migrate, contract: how the catalog moved to one shape for every kind without a minute of downtime, and the one step that did not go to plan.',
        meta: 'December 2026 · 8 min read',
        chips: ['prisma', 'postgres', 'api-design'],
    },
};

export const Repository: Story = {
    args: {
        href: 'https://github.com/example/repo',
        external: true,
        title: 'mcp-server',
        description: 'MCP HTTP API for the reading library.',
        chips: ['typescript', 'express', 'prisma', 'zod', 'mcp', 'render'],
    },
};
