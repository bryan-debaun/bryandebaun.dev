import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import Tabs from './Tabs';

const panel = (text: string) => <p className="m-0">{text}</p>;

const meta = {
    title: 'Components/Tabs',
    component: Tabs,
    args: {
        tabs: [
            { id: 'books', label: 'Books', panel: panel('Books panel') },
            { id: 'movies', label: 'Movies', panel: panel('Movies panel') },
            { id: 'games', label: 'Games', panel: panel('Games panel') },
            {
                id: 'creators',
                label: 'Creators',
                panel: panel('Creators panel'),
            },
        ],
    },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstSelected: Story = {};

export const StartsOnAnother: Story = {
    args: { selectedId: 'games' },
};
