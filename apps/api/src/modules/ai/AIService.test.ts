import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { AIService, type PreparedTurn, type StreamSink } from './AIService';
import type { ContextBuilder } from './context/ContextBuilder';
import type { ConversationService } from './conversations/ConversationService';
import { PromptManager } from './prompts/PromptManager';
import type { AIProvider, AIStreamEvent } from './provider/AIProvider';
import type { UsageService } from './usage/UsageService';

const saved: { status: string; content: string }[] = [];
const refunds: string[] = [];
const conversations = {
  unsummarized: async () => [],
  saveMessage: async (_u: string, m: { status: string; content: string }) => void saved.push(m),
  recordMessages: async () => true,
  maybeSummarize: async () => undefined,
} as unknown as ConversationService;
const usage = {
  refund: async (_u: string, day: string) => void refunds.push(day),
  addTokens: async () => undefined,
} as unknown as UsageService;

const service = (provider: AIProvider) =>
  new AIService({
    provider,
    conversations,
    usage,
    context: {} as ContextBuilder,
    prompts: new PromptManager(),
    getUser: async () => undefined,
    maxOutputTokens: 100,
    logger: pino({ level: 'silent' }),
    timeouts: { totalMs: 500, firstTokenMs: 50 },
  });

const turn = {
  userId: 'u',
  conversation: { conversationId: 'c', titled: true },
  content: 'hi',
  userMessageId: '1',
  assistantMessageId: '2',
  personalized: false,
  today: '2026-12-18',
  remaining: 10,
} as unknown as PreparedTurn;

const sink = () => {
  const events: { type: string; data: unknown }[] = [];
  const s: StreamSink = {
    meta: (data) => events.push({ type: 'meta', data }),
    delta: (data) => events.push({ type: 'delta', data }),
    done: (data) => events.push({ type: 'done', data }),
    error: (data) => events.push({ type: 'error', data }),
  };
  return { s, events };
};

/** Provider that waits for the abort signal and then ends without a done event. */
const hanging: AIProvider = {
  name: 'hang',
  async *streamChat({ signal }): AsyncIterable<AIStreamEvent> {
    await new Promise((r) => signal.addEventListener('abort', r, { once: true }));
    if (!signal.aborted) yield { type: 'delta', text: 'never' };
  },
  complete: async () => ({ text: '', usage: { inputTokens: 0, outputTokens: 0 } }),
};

describe('AIService.stream', () => {
  it('times out when no token arrives in time and refunds the quota', async () => {
    saved.length = refunds.length = 0;
    const { s, events } = sink();
    await service(hanging).stream(turn, s, new AbortController().signal);
    expect(events.at(-1)).toEqual({
      type: 'error',
      data: {
        code: 'AI_UNAVAILABLE',
        message: 'The coach took too long to answer. Please try again.',
      },
    });
    expect(saved).toEqual([expect.objectContaining({ status: 'error', content: '' })]);
    expect(refunds).toEqual(['2026-12-18']);
  });

  it('sends nothing after the client disconnects', async () => {
    saved.length = refunds.length = 0;
    const { s, events } = sink();
    const client = new AbortController();
    setTimeout(() => client.abort(), 10);
    await service(hanging).stream(turn, s, client.signal);
    expect(events.map((e) => e.type)).toEqual(['meta']);
    expect(saved[0]).toMatchObject({ status: 'error' });
    expect(refunds.length).toBe(1);
  });
});
