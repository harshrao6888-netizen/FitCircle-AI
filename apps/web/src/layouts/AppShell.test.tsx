import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';

vi.mock('@/features/auth/useAuth', () => ({ useSession: () => ({ data: { userId: 'u1' } }) }));

function renderAt(path: string) {
  const router = createMemoryRouter(
    [{ element: <AppShell />, children: [{ path: '*', element: <p>page content</p> }] }],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

describe('AppShell', () => {
  it('renders the five main sections in both navigations', () => {
    renderAt('/');
    const navs = screen.getAllByRole('navigation', { name: 'Main' });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      for (const label of ['Home', 'Workout', 'Progress', 'AI Coach', 'Profile']) {
        expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument();
      }
    }
    expect(screen.getByText('page content')).toBeInTheDocument();
  });

  it('marks the current section as active', () => {
    renderAt('/progress');
    for (const nav of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(nav).getByRole('link', { name: 'Progress' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    }
  });
});
