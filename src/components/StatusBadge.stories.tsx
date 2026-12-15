import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ItemStatus } from '@/lib/types';
import StatusBadge from './StatusBadge';

const meta = {
    title: 'Components/StatusBadge',
    component: StatusBadge,
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotStarted: Story = { args: { status: ItemStatus.NOT_STARTED } };
export const InProgress: Story = { args: { status: ItemStatus.IN_PROGRESS } };
export const Completed: Story = { args: { status: ItemStatus.COMPLETED } };
export const Unknown: Story = { args: { status: undefined } };
