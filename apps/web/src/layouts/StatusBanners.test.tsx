import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDraftStore } from '@/features/workout/draftStore';
import type { WorkoutDraft } from '@/features/workout/session';
import { StatusBanners } from './StatusBanners';

vi.mock('@/features/auth/useAuth', () => ({ useSession: () => ({ data: { userId: 'u1' } }) }));

const draft = (userId: string, dirty: boolean) =>
  ({ userId, dirty, baseVersion: 1, session: { sessionId: 's1' } }) as unknown as WorkoutDraft;

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <StatusBanners />
    </MemoryRouter>,
  );
}

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

describe('StatusBanners', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useDraftStore.setState({ draft: null });
  });

  it('shows nothing when online with nothing to sync', () => {
    const { container } = renderAt('/');
    expect(container).toBeEmptyDOMElement();
  });

  it('appears and disappears with the connection', () => {
    renderAt('/');
    setOnline(false);
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
    setOnline(true);
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();
  });

  it("links to the workout when this user's changes are only on this device", () => {
    useDraftStore.setState({ draft: draft('u1', true) });
    renderAt('/progress');
    expect(screen.getByRole('link', { name: /only on this device/ })).toHaveAttribute(
      'href',
      '/workout/active',
    );
  });

  it('stays hidden on the workout page, for synced drafts and for other users', () => {
    useDraftStore.setState({ draft: draft('u1', true) });
    const { unmount } = renderAt('/workout/active');
    expect(screen.queryByText(/only on this device/)).not.toBeInTheDocument();
    unmount();
    useDraftStore.setState({ draft: draft('u1', false) });
    renderAt('/');
    expect(screen.queryByText(/only on this device/)).not.toBeInTheDocument();
    useDraftStore.setState({ draft: draft('someone-else', true) });
    expect(screen.queryByText(/only on this device/)).not.toBeInTheDocument();
  });
});
