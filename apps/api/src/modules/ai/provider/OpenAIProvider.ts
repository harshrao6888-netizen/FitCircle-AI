import OpenAI, { APIConnectionError, APIError, APIUserAbortError } from 'openai';
import type {
  AIErrorCode,
  AIProvider,
  AIStreamEvent,
  ChatRequest,
  ChatTurn,
  TokenUsage,
} from './AIProvider';

const toInput = (messages: ChatTurn[]) =>
  messages.map((m) => ({ role: m.role, content: m.content }));

/** Map SDK errors to provider-neutral codes. Messages are generic: never echo provider bodies. */
export function classifyError(err: unknown): { code: AIErrorCode; message: string } {
  if (err instanceof APIConnectionError)
    return { code: 'UNAVAILABLE', message: 'Connection error' };
  if (err instanceof APIError) {
    if (err.status === 429) return { code: 'RATE_LIMITED', message: 'Provider rate limit' };
    if (err.status === 400)
      return { code: 'BAD_REQUEST', message: 'Provider rejected the request' };
    return { code: 'UNAVAILABLE', message: `Provider error ${err.status ?? ''}`.trim() };
  }
  return { code: 'UNAVAILABLE', message: 'Provider error' };
}

/**
 * OpenAI Responses API with `store: false` (no server-side conversation state).
 * The model always comes from configuration (OPENAI_MODEL); it is never hardcoded.
 */
export class OpenAIProvider implements AIProvider {
  readonly name = 'openai';
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
    client?: OpenAI,
  ) {
    // Retries are handled by AIService (once, and only before streaming starts).
    this.client = client ?? new OpenAI({ apiKey, maxRetries: 0, timeout: 60_000 });
  }

  async *streamChat(req: ChatRequest & { signal: AbortSignal }): AsyncIterable<AIStreamEvent> {
    try {
      const stream = await this.client.responses.create(
        {
          model: this.model,
          instructions: req.system,
          input: toInput(req.messages),
          max_output_tokens: req.maxOutputTokens,
          stream: true,
          store: false,
        },
        { signal: req.signal },
      );
      for await (const event of stream) {
        switch (event.type) {
          case 'response.output_text.delta':
            if (event.delta) yield { type: 'delta', text: event.delta };
            break;
          case 'response.completed':
          case 'response.incomplete': {
            // `incomplete` means the output token cap was reached: keep what was produced.
            const u = event.response.usage;
            yield {
              type: 'done',
              usage: { inputTokens: u?.input_tokens ?? 0, outputTokens: u?.output_tokens ?? 0 },
              model: event.response.model,
            };
            return;
          }
          case 'response.failed':
            yield { type: 'error', code: 'UNAVAILABLE', message: 'Provider response failed' };
            return;
          case 'error':
            yield { type: 'error', code: 'UNAVAILABLE', message: 'Provider stream error' };
            return;
        }
      }
      yield { type: 'error', code: 'UNAVAILABLE', message: 'Stream ended unexpectedly' };
    } catch (err) {
      if (err instanceof APIUserAbortError || req.signal.aborted) return;
      yield { type: 'error', ...classifyError(err) };
    }
  }

  async complete(req: ChatRequest): Promise<{ text: string; usage: TokenUsage }> {
    const res = await this.client.responses.create({
      model: this.model,
      instructions: req.system,
      input: toInput(req.messages),
      max_output_tokens: req.maxOutputTokens,
      store: false,
    });
    return {
      text: res.output_text,
      usage: {
        inputTokens: res.usage?.input_tokens ?? 0,
        outputTokens: res.usage?.output_tokens ?? 0,
      },
    };
  }
}
