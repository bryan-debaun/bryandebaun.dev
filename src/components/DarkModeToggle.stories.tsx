import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import DarkModeToggle from './DarkModeToggle';

// The toggle follows the theme on <html>: switch it with the toolbar's theme
// picker (the visual tests capture both). Clicking it changes the theme too.
const meta = {
    title: 'Components/DarkModeToggle',
    component: DarkModeToggle,
} satisfies Meta<typeof DarkModeToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
