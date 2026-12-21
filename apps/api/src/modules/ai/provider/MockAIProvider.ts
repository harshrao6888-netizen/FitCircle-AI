import { DATA_HEADER } from '../prompts/v1';
import type { AIProvider, AIStreamEvent, ChatRequest, TokenUsage } from './AIProvider';

export interface MockOptions {
  /** Reply text, or a function of the request. Default: a deterministic canned reply. */
  reply?: string | ((req: ChatRequest) => string);
  /** Delay between streamed chunks (ms). */
  chunkDelayMs?: number;
  /** Fail after streaming this many chunks (0 = before any text). */
  failAfterChunks?: number;
  /** Error code used when failing. */
  failCode?: 'UNAVAILABLE' | 'RATE_LIMITED' | 'BAD_REQUEST';
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (!ms) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

/** Rough token estimate shared with the context budget (≈ 4 characters per token). */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

/**
 * Deterministic provider for tests and credit-free development (AI_PROVIDER=mock).
 * Records every request in `calls` so tests can assert exactly what would be sent.
 */
export class MockAIProvider implements AIProvider {
  readonly name = 'mock';
  readonly calls: ChatRequest[] = [];
  options: MockOptions;

  constructor(options: MockOptions = {}) {
    this.options = options;
  }

  private replyFor(req: ChatRequest): string {
    const { reply } = this.options;
    if (typeof reply === 'function') return reply(req);
    if (reply !== undefined) return reply;
    const personalized = req.system.includes(DATA_HEADER);
    return (
      `This is the mock coach (no real AI is called). ` +
      `I received your message${personalized ? ' and your training data' : ' in general mode'}. ` +
      `Set AI_PROVIDER=openai with OPENAI_API_KEY and OPENAI_MODEL for real answers.`
    );
  }

  private usage(req: ChatRequest, text: string): TokenUsage {
    const input = req.system + req.messages.map((m) => m.content).join('\n');
    return { inputTokens: estimateTokens(input), outputTokens: estimateTokens(text) };
  }

  async *streamChat(req: ChatRequest & { signal: AbortSignal }): AsyncIterable<AIStreamEvent> {
    const { signal, ...rest } = req;
    this.calls.push(rest);
    const text = this.replyFor(rest);
    const chunks = text.match(/\S+\s*/g) ?? [];
    let sent = '';
    for (const [i, chunk] of chunks.entries()) {
      if (this.options.failAfterChunks === i) {
        yield {
          type: 'error',
          code: this.options.failCode ?? 'UNAVAILABLE',
          message: 'Mock failure',
        };
        return;
      }
      await sleep(this.options.chunkDelayMs ?? 0, signal);
      if (signal.aborted) return;
      sent += chunk;
      yield { type: 'delta', text: chunk };
    }
    if (
      this.options.failAfterChunks !== undefined &&
      this.options.failAfterChunks >= chunks.length
    ) {
      yield {
        type: 'error',
        code: this.options.failCode ?? 'UNAVAILABLE',
        message: 'Mock failure',
      };
      return;
    }
    yield { type: 'done', usage: this.usage(rest, sent), model: 'mock' };
  }

  async complete(req: ChatRequest): Promise<{ text: string; usage: TokenUsage }> {
    this.calls.push(req);
    const text = 'Summary (mock): earlier messages discussed training questions.';
    return { text, usage: this.usage(req, text) };
  }
}
