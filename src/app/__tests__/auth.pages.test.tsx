import {
    render,
    screen,
    fireEvent,
    waitFor,
    cleanup,
} from '@testing-library/react';
import RegisterPage from '@/app/register/RegisterForm';
import LoginPage from '@/app/login/LoginForm';
import LoginRoute from '@/app/login/page';
import RegisterRoute from '@/app/register/page';
import ForgotPasswordPage from '@/app/forgot-password/page';
import { describe, it, expect, vi } from 'vitest';
import { AuthContext } from '@/lib/auth';
import type React from 'react';

const pushMock = vi.fn();
// Mock Next app router hook used in pages
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: pushMock }) }));

describe('Auth pages', () => {
    it('renders register form', () => {
        render(<RegisterPage />);
        expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: /register/i }),
        ).toBeInTheDocument();
    });

    it('renders social login buttons on register', () => {
        render(<RegisterPage />);
        expect(screen.getByTestId('oauth-github')).toBeInTheDocument();
        expect(screen.getByTestId('oauth-google')).toBeInTheDocument();
    });

    it('renders login form', () => {
        render(<LoginPage />);
        expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: /sign in/i }),
        ).toBeInTheDocument();
        expect(screen.getByText(/forgot password\?/i)).toBeInTheDocument();
    });

    it('renders social login buttons on login', () => {
        render(<LoginPage />);
        expect(screen.getByTestId('oauth-github')).toBeInTheDocument();
        expect(screen.getByTestId('oauth-google')).toBeInTheDocument();
    });

    it('renders forgot-password form', () => {
        render(<ForgotPasswordPage />);
        expect(screen.getByTestId('reset-email')).toBeInTheDocument();
        expect(screen.getByTestId('reset-submit')).toBeInTheDocument();
    });

    it('password reset POSTs to /api/auth/reset-password', async () => {
        const fetchSpy = vi
            .spyOn(global, 'fetch')
            .mockResolvedValueOnce({ ok: true, json: async () => ({}) } as any);
        render(<ForgotPasswordPage />);
        fireEvent.change(screen.getByTestId('reset-email'), {
            target: { value: 'me@example.com' },
        });
        fireEvent.click(screen.getByTestId('reset-submit'));
        await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
        const [url, init] = (fetchSpy as any).mock.calls[0];
        expect(url).toBe('/api/auth/reset-password');
        expect(init?.headers?.['content-type']).toMatch(/application\/json/);
        fetchSpy.mockRestore();
    });

    it('shows client validation errors for register and login', async () => {
        render(<RegisterPage />);
        const regBtn = screen.getByTestId('register-submit');
        fireEvent.click(regBtn);
        expect(
            await screen.findByText(/Email and password are required\./i),
        ).toBeInTheDocument();

        // Clean up before rendering the next page to avoid duplicate messages in DOM
        cleanup();
        render(<LoginPage />);
        const loginBtn = screen.getByTestId('login-submit');
        fireEvent.click(loginBtn);
        expect(
            await screen.findByText(/Email and password are required\./i),
        ).toBeInTheDocument();
    });

    it('register success redirects to /login', async () => {
        const fetchSpy = vi
            .spyOn(global, 'fetch')
            .mockResolvedValueOnce({ ok: true, json: async () => ({}) } as any);
        render(<RegisterPage />);
        fireEvent.change(screen.getByTestId('register-email'), {
            target: { value: 'test@example.com' },
        });
        fireEvent.change(screen.getByTestId('register-password'), {
            target: { value: 'password123' },
        });
        fireEvent.change(screen.getByTestId('register-confirm'), {
            target: { value: 'password123' },
        });
        fireEvent.click(screen.getByTestId('register-submit'));
        await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/login'));
        fetchSpy.mockRestore();
    });

    it('register proxy uses JSON content-type and correct path', async () => {
        const fetchSpy = vi
            .spyOn(global, 'fetch')
            .mockResolvedValueOnce({ ok: true, json: async () => ({}) } as any);
        render(<RegisterPage />);
        fireEvent.change(screen.getByTestId('register-email'), {
            target: { value: 'proxy@example.com' },
        });
        fireEvent.change(screen.getByTestId('register-password'), {
            target: { value: 'password123' },
        });
        fireEvent.change(screen.getByTestId('register-confirm'), {
            target: { value: 'password123' },
        });
        fireEvent.click(screen.getByTestId('register-submit'));
        await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
        const [url, init] = (fetchSpy as any).mock.calls[0];
        expect(url).toBe('/api/auth/register');
        expect(init?.headers?.['content-type']).toMatch(/application\/json/);
        fetchSpy.mockRestore();
    });

    it('login success calls refresh and redirects to /', async () => {
        const mockRefresh = vi.fn(async () => {});
        const fetchSpy = vi
            .spyOn(global, 'fetch')
            .mockResolvedValueOnce({ ok: true, json: async () => ({}) } as any);
        render(
            <AuthContext.Provider
                value={{
                    user: null,
                    refresh: mockRefresh,
                    logout: async () => {},
                    isAuthenticated: false,
                }}
            >
                <LoginPage />
            </AuthContext.Provider>,
        );
        fireEvent.change(screen.getByTestId('login-email'), {
            target: { value: 'me@example.com' },
        });
        fireEvent.change(screen.getByTestId('login-password'), {
            target: { value: 'password123' },
        });
        fireEvent.click(screen.getByTestId('login-submit'));
        await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
        await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/'));
        fetchSpy.mockRestore();
    });

    describe('coming back after signing in (#196)', () => {
        async function signIn(ui: React.ReactElement) {
            pushMock.mockClear();
            const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValueOnce({
                ok: true,
                json: async () => ({}),
            } as any);
            render(
                <AuthContext.Provider
                    value={{
                        user: null,
                        refresh: async () => {},
                        logout: async () => {},
                        isAuthenticated: false,
                    }}
                >
                    {ui}
                </AuthContext.Provider>,
            );
            fireEvent.change(screen.getByTestId('login-email'), {
                target: { value: 'me@example.com' },
            });
            fireEvent.change(screen.getByTestId('login-password'), {
                target: { value: 'password123' },
            });
            fireEvent.click(screen.getByTestId('login-submit'));
            await waitFor(() => expect(pushMock).toHaveBeenCalled());
            fetchSpy.mockRestore();
            return pushMock.mock.calls[0][0];
        }

        it('returns to the page named in ?next=', async () => {
            const ui = await LoginRoute({
                searchParams: Promise.resolve({ next: '/media?tab=games' }),
            });
            expect(await signIn(ui)).toBe('/media?tab=games');
        });

        it('goes home instead of to another site', async () => {
            const ui = await LoginRoute({
                searchParams: Promise.resolve({ next: '//evil.example/x' }),
            });
            expect(await signIn(ui)).toBe('/');
        });

        it('goes home when there is no ?next=', async () => {
            expect(await signIn(await LoginRoute())).toBe('/');
        });

        it('register sends on to sign-in, still carrying ?next=', async () => {
            pushMock.mockClear();
            const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValueOnce({
                ok: true,
                json: async () => ({}),
            } as any);
            render(
                await RegisterRoute({
                    searchParams: Promise.resolve({ next: '/resume' }),
                }),
            );
            fireEvent.change(screen.getByTestId('register-email'), {
                target: { value: 'test@example.com' },
            });
            fireEvent.change(screen.getByTestId('register-password'), {
                target: { value: 'password123' },
            });
            fireEvent.change(screen.getByTestId('register-confirm'), {
                target: { value: 'password123' },
            });
            fireEvent.click(screen.getByTestId('register-submit'));
            await waitFor(() =>
                expect(pushMock).toHaveBeenCalledWith('/login?next=%2Fresume'),
            );
            fetchSpy.mockRestore();
        });
    });
});
