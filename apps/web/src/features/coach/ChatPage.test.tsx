import { AI_CONSENT_VERSION, type AiMessage } from '@fitcircle/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiClient';
import { ChatPage } from './ChatPage';
import type { CoachEvent } from './sse';

const get = vi.fn();
vi.mock('@/services/api', () => ({
  getApi: () => ({ get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() }),
}));
const stream = vi.fn();
vi.mock('./sse', () => ({
  streamCoachReply: (...args: unknown[]) => stream(...args) as Promise<void>,
}));

const msg = (id: string, role: AiMessage['role'], content: string, status = 'complete') =>
  ({ messageId: id, role, content, status, createdAt: '2026-12-21T10:00:00Z' }) as AiMessage;

let stored: AiMessage[];
let status: { available: boolean; dailyLimit: number; remainingToday: number };

function mockApi(conversationMissing = false) {
  get.mockImplementation((path: string) => {
    if (path === '/profile')
      return Promise.resolve({
        data: { aiConsent: { granted: true, version: AI_CONSENT_VERSION } },
      });
    if (path.startsWith('/ai/conversations?'))
      return Promise.resolve({
        data: [{ conversationId: 'c1', title: 'Bench progress', messageCount: 0 }],
        meta: status,
      });
    if (conversationMissing)
      return Promise.reject(new ApiError(404, 'NOT_FOUND', 'Conversation not found'));
    // Newest first, as the API returns them.
    return Promise.resolve({ data: [...stored].reverse(), meta: {} });
  });
}

function renderChat() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/coach/c1']}>
        <Routes>
          <Route path="/coach/:id" element={<ChatPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const box = () => screen.getByLabelText('Message the coach');
const ask = (text: string) => {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /send/i }));
};

describe('ChatPage', () => {
  beforeEach(() => {
    get.mockReset();
    stream.mockReset();
    stored = [];
    status = { available: true, dailyLimit: 20, remainingToday: 5 };
  });

  it('streams the reply, then shows the stored conversation and updated quota', async () => {
    mockApi();
    renderChat();
    expect(await screen.findByText('Bench progress')).toBeInTheDocument();
    expect(await screen.findByText('5 of 20 messages left today')).toBeInTheDocument();

    let release!: () => void;
    stream.mockImplementation(
      async (_id: string, content: string, onEvent: (e: CoachEvent) => void) => {
        onEvent({ event: 'delta', data: { text: 'Your bench is **up 5 kg**.' } });
        await new Promise<void>((r) => (release = r));
        stored = [msg('1', 'user', content), msg('2', 'assistant', 'Your bench is **up 5 kg**.')];
        onEvent({
          event: 'done',
          data: { usage: { inputTokens: 1, outputTokens: 1 }, remainingToday: 4 },
        });
      },
    );
    ask('Is my bench improving?');

    expect(await screen.findByText('up 5 kg')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
    expect(box()).toHaveValue('');
    expect(stream).toHaveBeenCalledWith(
      'c1',
      'Is my bench improving?',
      expect.any(Function),
      expect.any(AbortSignal),
    );

    release();
    expect(await screen.findByText('4 of 20 messages left today')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /stop/i })).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText('Is my bench improving?')).toHaveLength(1);
    expect(screen.getByText('up 5 kg').tagName).toBe('STRONG');
  });

  it('puts a question rejected by the daily limit back in the composer', async () => {
    mockApi();
    renderChat();
    await screen.findByText('5 of 20 messages left today');
    stream.mockRejectedValue(
      new ApiError(429, 'AI_QUOTA_EXCEEDED', "You've used today's 20 coach messages."),
    );
    ask('How consistent am I?');

    expect(await screen.findByText("You've used today's 20 coach messages.")).toBeInTheDocument();
    expect(box()).toHaveValue('How consistent am I?');
    expect(box()).toBeDisabled();
    expect(screen.getByText('Daily limit reached. More messages tomorrow.')).toBeInTheDocument();
  });

  it('shows a mid-stream failure and the stored partial reply', async () => {
    mockApi();
    renderChat();
    await screen.findByText('5 of 20 messages left today');
    stream.mockImplementation((_id: string, content: string, onEvent: (e: CoachEvent) => void) => {
      stored = [msg('1', 'user', content), msg('2', 'assistant', 'Start with', 'partial')];
      onEvent({
        event: 'error',
        data: { code: 'AI_UNAVAILABLE', message: 'The coach is unavailable.', partial: true },
      });
      return Promise.resolve();
    });
    ask('Plan my week');

    expect(await screen.findByText('The coach is unavailable.')).toBeInTheDocument();
    expect(await screen.findByText('This reply was interrupted.')).toBeInTheDocument();
    expect(box()).toHaveValue('');
  });

  it('offers example questions in an empty conversation', async () => {
    mockApi();
    renderChat();
    fireEvent.click(await screen.findByRole('button', { name: 'Is my bench press improving?' }));
    expect(box()).toHaveValue('Is my bench press improving?');
  });

  it('disables sending when the coach is unavailable', async () => {
    status = { ...status, available: false };
    mockApi();
    renderChat();
    expect(await screen.findByText(/coach is unavailable right now/)).toBeInTheDocument();
    expect(box()).toBeDisabled();
  });

  it('shows not found for a deleted or foreign conversation', async () => {
    mockApi(true);
    renderChat();
    expect(await screen.findByText('Conversation not found')).toBeInTheDocument();
  });
});
