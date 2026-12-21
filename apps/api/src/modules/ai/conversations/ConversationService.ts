import type { AiConversation, AiMessage, PaginationQuery } from '@fitcircle/shared';
import { ulid } from 'ulid';
import { decodeCursor, encodeCursor } from '../../../utils/cursor';
import { AppError } from '../../../utils/errors';
import type { ConversationItem, MessageItem } from '../ai.types';
import type { ChatTurn, TokenUsage } from '../provider/AIProvider';
import type { AIProvider } from '../provider/AIProvider';
import { HISTORY_MESSAGES, type PromptManager } from '../prompts/PromptManager';
import type { ConversationRepository } from './ConversationRepository';
import type { MessageRepository } from './MessageRepository';

export const DEFAULT_TITLE = 'New chat';
/** Summarize once at least this many messages have fallen out of the recent window. */
export const SUMMARY_BATCH = 6;
const SUMMARY_MAX_CHARS = 2000;

export function toConversation(c: ConversationItem): AiConversation {
  return {
    conversationId: c.conversationId,
    title: c.title,
    messageCount: c.messageCount,
    ...(c.lastMessageAt ? { lastMessageAt: c.lastMessageAt } : {}),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export function toMessage(m: MessageItem): AiMessage {
  return {
    messageId: m.messageId,
    role: m.role,
    content: m.content,
    status: m.status,
    createdAt: m.createdAt,
  };
}

/** A short title from the first question (stored data, never logged). */
export function titleFrom(content: string): string {
  const oneLine = content.replace(/\s+/g, ' ').trim();
  return oneLine.length > 60 ? `${oneLine.slice(0, 59).trimEnd()}…` : oneLine;
}

/** Turns the model should see: failed replies (no content) are left out. */
export const toTurns = (messages: MessageItem[]): ChatTurn[] =>
  messages
    .filter((m) => m.status !== 'error' && m.content)
    .map((m) => ({ role: m.role, content: m.content }));

export class ConversationService {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly messages: MessageRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async create(userId: string, title?: string): Promise<AiConversation> {
    const now = this.clock().toISOString();
    const item: ConversationItem = {
      userId,
      conversationId: ulid(),
      title: title ?? DEFAULT_TITLE,
      titled: title !== undefined,
      messageCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    await this.conversations.create(userId, item);
    return toConversation(item);
  }

  async list(
    userId: string,
    query: PaginationQuery,
  ): Promise<{ items: AiConversation[]; nextCursor?: string }> {
    const startKey = decodeCursor(query.cursor, { name: 'userId', value: userId }, [
      'userId',
      'conversationId',
    ]);
    const page = await this.conversations.list(userId, query.limit, startKey);
    return { items: page.items.map(toConversation), nextCursor: encodeCursor(page.lastKey) };
  }

  /** Missing and not-owned conversations are both 404. */
  async get(userId: string, conversationId: string): Promise<ConversationItem> {
    const c = await this.conversations.get(userId, conversationId);
    if (!c) throw AppError.notFound('Conversation');
    return c;
  }

  async listMessages(
    userId: string,
    conversationId: string,
    query: PaginationQuery,
  ): Promise<{ items: AiMessage[]; nextCursor?: string }> {
    await this.get(userId, conversationId);
    const startKey = decodeCursor(query.cursor, { name: 'conversationId', value: conversationId }, [
      'conversationId',
      'messageId',
    ]);
    const page = await this.messages.page(userId, conversationId, query.limit, startKey);
    return { items: page.items.map(toMessage), nextCursor: encodeCursor(page.lastKey) };
  }

  async delete(userId: string, conversationId: string): Promise<void> {
    if (!(await this.conversations.delete(userId, conversationId)))
      throw AppError.notFound('Conversation');
    await this.messages.deleteAll(userId, conversationId);
  }

  saveMessage(userId: string, item: MessageItem): Promise<void> {
    return this.messages.put(userId, item);
  }

  recordMessages(userId: string, c: ConversationItem, added: number, firstQuestion: string) {
    return this.conversations.recordMessages(
      userId,
      c.conversationId,
      added,
      this.clock().toISOString(),
      c.titled ? undefined : titleFrom(firstQuestion),
    );
  }

  /** Messages not yet folded into the summary, oldest first. */
  unsummarized(userId: string, c: ConversationItem): Promise<MessageItem[]> {
    return this.messages.after(userId, c.conversationId, c.summarizedThroughMessageId);
  }

  /**
   * Fold messages that have left the recent window into the rolling summary
   * (docs/AI_INTEGRATION.md §6). Returns the summary's token usage, if one was made.
   */
  async maybeSummarize(
    userId: string,
    conversationId: string,
    provider: AIProvider,
    prompts: PromptManager,
  ): Promise<TokenUsage | undefined> {
    const c = await this.conversations.get(userId, conversationId);
    if (!c) return undefined;
    const pending = await this.unsummarized(userId, c);
    const older = pending.slice(0, Math.max(0, pending.length - HISTORY_MESSAGES));
    if (older.length < SUMMARY_BATCH) return undefined;
    const res = await provider.complete(prompts.summaryRequest(c.summary, toTurns(older)));
    const summary = res.text.trim().slice(0, SUMMARY_MAX_CHARS);
    if (summary)
      await this.conversations.setSummary(userId, conversationId, summary, older.at(-1)!.messageId);
    return res.usage;
  }
}
