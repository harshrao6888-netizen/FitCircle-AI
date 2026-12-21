import type { AiConversation, AiMessage } from '@fitcircle/shared';
import type { TokenUsage } from './provider/AIProvider';

/** AIConversations item (docs/DATABASE.md §3.9). */
export interface ConversationItem extends AiConversation {
  userId: string;
  /** True once the title was given by the user or derived from the first message. */
  titled?: boolean;
  summary?: string;
  summarizedThroughMessageId?: string;
}

/** AIMessages item (docs/DATABASE.md §3.10). */
export interface MessageItem extends AiMessage {
  conversationId: string;
  userId: string;
  provider?: string;
  model?: string;
  promptVersion?: string;
  contextSections?: string[];
  usage?: TokenUsage;
}
