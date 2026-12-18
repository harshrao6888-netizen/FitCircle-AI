import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicOnly, RequireAuth, RequireNoProfile, RequireProfile } from './guards';

const session = vi.hoisted(() => ({ value: { data: null as unknown, isPending: false } }));
const profile = vi.hoisted(() => ({
  value: { data: null as unknown, isPending: false, isError: false, refetch: () => undefined },
}));

vi.mock('@/features/auth/useAuth', () => ({ useSession: () => session.value }));
vi.mock('@/features/profile/api', () => ({ useProfile: () => profile.value }));

function renderApp(path: string) {
  const router = createMemoryRouter(
    [
      { element: <PublicOnly />, children: [{ path: 'login', element: <p>login page</p> }] },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <RequireNoProfile />,
            children: [{ path: 'onboarding', element: <p>onboarding page</p> }],
          },
          { element: <RequireProfile />, children: [{ path: '/', element: <p>home page</p> }] },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
}

describe('route guards', () => {
  beforeEach(() => {
    session.value = { data: null, isPending: false };
    profile.value = { data: null, isPending: false, isError: false, refetch: () => undefined };
  });

  it('sends signed-out users to login', () => {
    renderApp('/');
    expect(screen.getByText('login page')).toBeInTheDocument();
  });

  it('sends signed-in users without a profile to onboarding', () => {
    session.value = { data: { userId: 'u1' }, isPending: false };
    renderApp('/');
    expect(screen.getByText('onboarding page')).toBeInTheDocument();
  });

  it('lets onboarded users into the app and keeps them out of onboarding and login', () => {
    session.value = { data: { userId: 'u1' }, isPending: false };
    profile.value = { ...profile.value, data: { name: 'Asha' } };
    renderApp('/onboarding');
    expect(screen.getByText('home page')).toBeInTheDocument();
  });

  it('redirects signed-in users away from login', () => {
    session.value = { data: { userId: 'u1' }, isPending: false };
    profile.value = { ...profile.value, data: { name: 'Asha' } };
    renderApp('/login');
    expect(screen.getByText('home page')).toBeInTheDocument();
  });

  it('shows a retry state when the profile fails to load', () => {
    session.value = { data: { userId: 'u1' }, isPending: false };
    profile.value = { ...profile.value, isError: true };
    renderApp('/');
    expect(screen.getByText("Couldn't load your profile")).toBeInTheDocument();
  });
});
