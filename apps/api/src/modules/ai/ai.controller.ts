import type { PaginationQuery } from '@fitcircle/shared';
import type { Request, Response } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import type { AIService } from './AIService';
import type { ConversationService } from './conversations/ConversationService';
import { SseWriter } from './streaming/sse';

const idOf = (req: Request) => (req.valid!.params as { id: string }).id;

export class AIController {
  constructor(
    private readonly ai: AIService,
    private readonly conversations: ConversationService,
  ) {}

  create = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { title } = req.valid!.body as { title?: string };
    res.status(201).json({ data: await this.conversations.create(userId, title) });
  };

  /** Conversations, plus availability and today's remaining quota in `meta`. */
  list = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const [page, status] = await Promise.all([
      this.conversations.list(userId, req.valid!.query as PaginationQuery),
      this.ai.status(userId),
    ]);
    res.json({
      data: page.items,
      meta: { ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}), ...status },
    });
  };

  messages = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const page = await this.conversations.listMessages(
      userId,
      idOf(req),
      req.valid!.query as PaginationQuery,
    );
    res.json({ data: page.items, meta: page.nextCursor ? { nextCursor: page.nextCursor } : {} });
  };

  delete = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await this.conversations.delete(userId, idOf(req));
    res.status(204).end();
  };

  /** Checks run first (JSON errors); then the reply streams as SSE. */
  send = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    const { content } = req.valid!.body as { content: string };
    const turn = await this.ai.prepare(userId, idOf(req), content);
    const sse = new SseWriter(res);
    await this.ai.stream(
      turn,
      {
        meta: (d) => sse.send('meta', d),
        delta: (text) => sse.send('delta', { text }),
        done: (d) => sse.send('done', d),
        error: (d) => sse.send('error', d),
      },
      sse.signal,
    );
    sse.end();
  };
}
