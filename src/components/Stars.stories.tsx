import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import Stars from './Stars';

// A 1-10 rating shown as five stars, to the nearest half.
const meta = {
    title: 'Components/Stars',
    component: Stars,
    argTypes: { value: { control: { type: 'range', min: 0, max: 10 } } },
} satisfies Meta<typeof Stars>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ten: Story = { args: { value: 10 } };
export const Seven: Story = { args: { value: 7 } };
export const Two: Story = { args: { value: 2 } };
