import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AuthContext, type AuthContextType } from '@/lib/auth';
import Header from './Header';

const signedOut: AuthContextType = {
    user: null,
    refresh: async () => {},
    logout: async () => {},
    isAuthenticated: false,
};

const meta = {
    title: 'Components/Header',
    component: Header,
    parameters: {
        layout: 'fullscreen',
        nextjs: { navigation: { pathname: '/about' } },
    },
    decorators: [
        (Story, { parameters }) => (
            <AuthContext.Provider value={parameters.auth ?? signedOut}>
                <Story />
            </AuthContext.Provider>
        ),
    ],
} satisfies Meta<typeof Header>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignedOut: Story = {};

export const SignedInAsAdmin: Story = {
    parameters: {
        nextjs: { navigation: { pathname: '/media' } },
        auth: {
            ...signedOut,
            user: { id: 'u1', email: 'reader@example.com', isAdmin: true },
            isAuthenticated: true,
        } satisfies AuthContextType,
    },
};
