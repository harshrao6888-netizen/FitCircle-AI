export interface AiConversation {
  conversationId: string;
  title: string;
  messageCount: number;
  lastMessageAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type AiMessageStatus = 'complete' | 'partial' | 'error';

export interface AiMessage {
  messageId: string;
  role: 'user' | 'assistant';
  content: string;
  status: AiMessageStatus;
  createdAt: string;
}

/** Quota and availability, returned as `meta` of GET /ai/conversations. */
export interface AiStatus {
  /** False when the AI provider is not configured; other features keep working. */
  available: boolean;
  dailyLimit: number;
  remainingToday: number;
}

/** Payloads of the SSE events sent by POST /ai/conversations/:id/messages. */
export interface AiStreamMeta {
  userMessageId: string;
  assistantMessageId: string;
  personalized: boolean;
}
export interface AiStreamDelta {
  text: string;
}
export interface AiStreamDone {
  usage: { inputTokens: number; outputTokens: number };
  remainingToday: number;
}
export interface AiStreamError {
  code: 'AI_UNAVAILABLE' | 'RATE_LIMITED' | 'INTERNAL';
  message: string;
  /** True when part of the reply was produced and saved as `partial`. */
  partial?: boolean;
}
