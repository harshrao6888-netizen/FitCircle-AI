/** Provider-agnostic chat interface (docs/AI_INTEGRATION.md §3). */

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export type AIErrorCode = 'UNAVAILABLE' | 'RATE_LIMITED' | 'BAD_REQUEST';

export type AIStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; usage: TokenUsage; model: string }
  | { type: 'error'; code: AIErrorCode; message: string };

export interface ChatRequest {
  system: string;
  messages: ChatTurn[];
  maxOutputTokens: number;
}

export interface AIProvider {
  readonly name: string;
  /** Streams a reply. Ends with exactly one `done` or `error` event; never throws for provider errors. */
  streamChat(req: ChatRequest & { signal: AbortSignal }): AsyncIterable<AIStreamEvent>;
  /** One-shot completion (used for rolling summaries). Throws on failure. */
  complete(req: ChatRequest): Promise<{ text: string; usage: TokenUsage }>;
}
