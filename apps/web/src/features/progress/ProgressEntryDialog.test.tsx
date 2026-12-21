import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressEntryDialog } from './ProgressEntryDialog';

const post = vi.fn();
vi.mock('@/services/api', () => ({
  getApi: () => ({ post, patch: vi.fn(), delete: vi.fn(), get: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderDialog() {
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProgressEntryDialog open onOpenChange={onOpenChange} units="imperial" today="2026-12-18" />
    </QueryClientProvider>,
  );
  return onOpenChange;
}

describe('ProgressEntryDialog', () => {
  beforeEach(() => {
    post.mockReset();
  });

  it('converts display units to kg and cm before saving', async () => {
    post.mockResolvedValue({ data: {} });
    const onOpenChange = renderDialog();
    fireEvent.change(screen.getByLabelText('Weight (lb)'), { target: { value: '170' } });
    fireEvent.change(screen.getByLabelText('Waist'), { target: { value: '32,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/progress', {
      date: '2026-12-18',
      weightKg: 77.111,
      waistCm: 82.55,
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('shows field errors instead of saving unrealistic values or future dates', () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText('Weight (lb)'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText("The date can't be in the future")).toBeInTheDocument();
    expect(screen.getByText('Enter a realistic weight')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});
