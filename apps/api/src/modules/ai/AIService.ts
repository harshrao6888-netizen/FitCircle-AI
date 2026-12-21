import {
  AI_CONSENT_VERSION,
  type AiStatus,
  type AiStreamDone,
  type AiStreamError,
  type AiStreamMeta,
} from '@fitcircle/shared';
import type { Logger } from 'pino';
import { monotonicFactory } from 'ulid';
import { AppError } from '../../utils/errors';
import type { UserItem } from '../profile/profile.types';
import type { ConversationItem, MessageItem } from './ai.types';
import type { ContextBuilder } from './context/ContextBuilder';
import { toTurns, type ConversationService } from './conversations/ConversationService';
import type { PromptManager } from './prompts/PromptManager';
import type { AIErrorCode, AIProvider, ChatRequest, TokenUsage } from './provider/AIProvider';
import type { UsageService } from './usage/UsageService';

export interface StreamSink {
  meta(data: AiStreamMeta): void;
  delta(text: string): void;
  done(data: AiStreamDone): void;
  error(data: AiStreamError): void;
}

export interface Timeouts {
  totalMs: number;
  firstTokenMs: number;
}

/** Everything checked before the stream opens (errors here become normal JSON responses). */
export interface PreparedTurn {
  userId: string;
  conversation: ConversationItem;
  user: UserItem;
  content: string;
  userMessageId: string;
  assistantMessageId: string;
  personalized: boolean;
  today: string;
  remaining: number;
}

export interface AIServiceDeps {
  provider: AIProvider | null;
  conversations: ConversationService;
  usage: UsageService;
  context: ContextBuilder;
  prompts: PromptManager;
  getUser: (userId: string) => Promise<UserItem | undefined>;
  maxOutputTokens: number;
  logger: Logger;
  timeouts?: Timeouts;
  clock?: () => Date;
}

const UNAVAILABLE_MESSAGE = 'The coach is unavailable right now. Please try again later.';
const FRIENDLY: Record<AIErrorCode | 'TIMEOUT', string> = {
  UNAVAILABLE: UNAVAILABLE_MESSAGE,
  BAD_REQUEST: UNAVAILABLE_MESSAGE,
  RATE_LIMITED: 'The coach is busy right now. Please try again in a minute.',
  TIMEOUT: 'The coach took too long to answer. Please try again.',
};

export const hasConsent = (user: Pick<UserItem, 'aiConsent'>) =>
  user.aiConsent?.granted === true && user.aiConsent.version === AI_CONSENT_VERSION;

type Outcome =
  | { kind: 'done'; text: string; usage: TokenUsage; model: string }
  | { kind: 'failed'; text: string; code: AIErrorCode | 'TIMEOUT' }
  | { kind: 'aborted'; text: string };

/** Orchestrates one coach turn (docs/AI_INTEGRATION.md §2, §8). */
export class AIService {
  private readonly nextId = monotonicFactory();
  private readonly clock: () => Date;
  private readonly timeouts: Timeouts;
  /** Background work (rolling summaries); tests await it via idle(). */
  private readonly background = new Set<Promise<unknown>>();

  constructor(private readonly deps: AIServiceDeps) {
    this.clock = deps.clock ?? (() => new Date());
    this.timeouts = deps.timeouts ?? { totalMs: 60_000, firstTokenMs: 15_000 };
  }

  get available(): boolean {
    return this.deps.provider !== null;
  }

  async status(userId: string): Promise<AiStatus> {
    return {
      available: this.available,
      dailyLimit: this.deps.usage.dailyLimit,
      remainingToday: await this.deps.usage.remaining(userId),
    };
  }

  async prepare(userId: string, conversationId: string, content: string): Promise<PreparedTurn> {
    if (!this.deps.provider) throw new AppError('AI_UNAVAILABLE', 503, UNAVAILABLE_MESSAGE);
    const conversation = await this.deps.conversations.get(userId, conversationId);
    const user = await this.deps.getUser(userId);
    if (!user) throw AppError.notFound('Profile');
    const { today, remaining } = await this.deps.usage.consume(userId, user.timezone);

    const userMessageId = this.nextId();
    try {
      await this.deps.conversations.saveMessage(userId, {
        conversationId,
        userId,
        messageId: userMessageId,
        role: 'user',
        content,
        status: 'complete',
        createdAt: this.clock().toISOString(),
      });
    } catch (err) {
      await this.deps.usage.refund(userId, today);
      throw err;
    }
    return {
      userId,
      conversation,
      user,
      content,
      userMessageId,
      assistantMessageId: this.nextId(),
      personalized: hasConsent(user),
      today,
      remaining,
    };
  }

  /** Streams the reply into `sink`. Never throws: failures become an `error` event. */
  async stream(turn: PreparedTurn, sink: StreamSink, signal: AbortSignal): Promise<void> {
    const { userId, conversation } = turn;
    const log = this.deps.logger.child({ userId, conversationId: conversation.conversationId });
    sink.meta({
      userMessageId: turn.userMessageId,
      assistantMessageId: turn.assistantMessageId,
      personalized: turn.personalized,
    });

    let outcome: Outcome;
    let contextSections: string[] | undefined;
    try {
      const request = await this.buildRequest(turn).then((r) => {
        contextSections = r.sections;
        return r.request;
      });
      outcome = await this.run(request, sink, signal);
    } catch (err) {
      log.error({ err }, 'AI turn failed before streaming');
      outcome = { kind: 'failed', text: '', code: 'UNAVAILABLE' };
    }

    try {
      await this.finish(turn, outcome, contextSections, sink);
    } catch (err) {
      log.error({ err }, 'Could not save the AI reply');
      if (outcome.kind !== 'aborted')
        sink.error({ code: 'INTERNAL', message: 'Could not save the reply.' });
      return;
    }

    if (outcome.kind === 'done') this.summarizeLater(turn, log);
  }

  /** Wait for background summaries (tests). */
  async idle(): Promise<void> {
    while (this.background.size) await Promise.allSettled([...this.background]);
  }

  private async buildRequest(
    turn: PreparedTurn,
  ): Promise<{ request: ChatRequest; sections?: string[] }> {
    const { userId, conversation, user } = turn;
    const [context, history] = await Promise.all([
      turn.personalized
        ? this.deps.context.build(userId, user, turn.content, this.clock())
        : undefined,
      this.deps.conversations.unsummarized(userId, conversation),
    ]);
    const request = this.deps.prompts.build({
      context: context?.block,
      summary: conversation.summary,
      history: toTurns(history),
      maxOutputTokens: this.deps.maxOutputTokens,
    });
    return { request, sections: context?.sections };
  }

  /** One retry on a connection-type error, only before any text was streamed. */
  private async run(request: ChatRequest, sink: StreamSink, signal: AbortSignal): Promise<Outcome> {
    const provider = this.deps.provider!;
    const ctrl = new AbortController();
    let timedOut = false;
    const timeout = () => {
      timedOut = true;
      ctrl.abort();
    };
    const onClientAbort = () => ctrl.abort();
    signal.addEventListener('abort', onClientAbort, { once: true });
    const total = setTimeout(timeout, this.timeouts.totalMs);
    let firstToken: NodeJS.Timeout | undefined = setTimeout(timeout, this.timeouts.firstTokenMs);
    let text = '';

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        let retry = false;
        for await (const ev of provider.streamChat({ ...request, signal: ctrl.signal })) {
          if (ev.type === 'delta') {
            if (firstToken) firstToken = (clearTimeout(firstToken), undefined);
            text += ev.text;
            sink.delta(ev.text);
          } else if (ev.type === 'done') {
            return { kind: 'done', text, usage: ev.usage, model: ev.model };
          } else {
            if (!text && attempt === 0 && ev.code === 'UNAVAILABLE' && !ctrl.signal.aborted) {
              retry = true;
              break;
            }
            return { kind: 'failed', text, code: ev.code };
          }
        }
        if (!retry) break;
      }
      if (signal.aborted) return { kind: 'aborted', text };
      return { kind: 'failed', text, code: timedOut ? 'TIMEOUT' : 'UNAVAILABLE' };
    } finally {
      clearTimeout(total);
      clearTimeout(firstToken);
      signal.removeEventListener('abort', onClientAbort);
    }
  }

  private async finish(
    turn: PreparedTurn,
    outcome: Outcome,
    contextSections: string[] | undefined,
    sink: StreamSink,
  ): Promise<void> {
    const { userId, conversation } = turn;
    const provider = this.deps.provider!;
    const status: MessageItem['status'] =
      outcome.kind === 'done' ? 'complete' : outcome.text ? 'partial' : 'error';
    await this.deps.conversations.saveMessage(userId, {
      conversationId: conversation.conversationId,
      userId,
      messageId: turn.assistantMessageId,
      role: 'assistant',
      content: outcome.text,
      status,
      provider: provider.name,
      promptVersion: this.deps.prompts.version,
      ...(contextSections ? { contextSections } : {}),
      ...(outcome.kind === 'done' ? { model: outcome.model, usage: outcome.usage } : {}),
      createdAt: this.clock().toISOString(),
    });
    await this.deps.conversations.recordMessages(userId, conversation, 2, turn.content);

    if (outcome.kind === 'done') {
      await this.deps.usage.addTokens(userId, turn.today, outcome.usage);
      sink.done({ usage: outcome.usage, remainingToday: turn.remaining });
      return;
    }
    // Nothing was produced: the message doesn't count against today's quota.
    let remaining = turn.remaining;
    if (!outcome.text) {
      await this.deps.usage.refund(userId, turn.today);
      remaining += 1;
    }
    this.deps.logger.warn(
      {
        userId,
        conversationId: conversation.conversationId,
        outcome: outcome.kind,
        status,
        remaining,
      },
      'AI reply not completed',
    );
    if (outcome.kind === 'failed')
      sink.error({
        code: outcome.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'AI_UNAVAILABLE',
        message: FRIENDLY[outcome.code],
        ...(outcome.text ? { partial: true } : {}),
      });
  }

  private summarizeLater(turn: PreparedTurn, log: Logger) {
    const { userId, conversation, today } = turn;
    const job = this.deps.conversations
      .maybeSummarize(userId, conversation.conversationId, this.deps.provider!, this.deps.prompts)
      .then((usage) => usage && this.deps.usage.addTokens(userId, today, usage))
      .catch((err: unknown) => log.warn({ err }, 'Conversation summary failed'))
      .finally(() => this.background.delete(job));
    this.background.add(job);
  }
}
