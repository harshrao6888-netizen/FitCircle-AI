import type { AiStreamError } from '@fitcircle/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import { coachKeys } from './api';
import { streamCoachReply } from './sse';

/** The turn shown locally while it streams, until the stored messages are refetched. */
export interface PendingTurn {
  question: string;
  reply: string;
  streaming: boolean;
}

export interface ChatFailure {
  message: string;
  /** The question was rejected before it was stored; the composer gets it back to resend. */
  unsent?: string;
}

export function errorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Try again.';
  if (err.code === 'AI_QUOTA_EXCEEDED' || err.code === 'AI_UNAVAILABLE') return err.message;
  if (err.code === 'RATE_LIMITED')
    return 'You are sending messages quickly. Wait a moment and try again.';
  if (err.status === 404) return 'This conversation no longer exists.';
  return err.message;
}

/**
 * One streaming turn at a time. Once the stream ends, the stored messages (including a
 * partial or failed reply, which the server saves) are refetched and replace the local turn.
 */
export function useCoachChat(conversationId: string) {
  const qc = useQueryClient();
  const [turn, setTurn] = useState<PendingTurn>();
  const [failure, setFailure] = useState<ChatFailure>();
  const [remaining, setRemaining] = useState<number>();
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const send = useCallback(
    async (question: string): Promise<ChatFailure | undefined> => {
      const ctrl = new AbortController();
      abort.current = ctrl;
      setFailure(undefined);
      setTurn({ question, reply: '', streaming: true });
      let streamError: AiStreamError | undefined;
      let finished = false;
      let result: ChatFailure | undefined;
      try {
        await streamCoachReply(
          conversationId,
          question,
          (e) => {
            if (e.event === 'delta')
              setTurn((t) => (t ? { ...t, reply: t.reply + e.data.text } : t));
            else if (e.event === 'done') {
              finished = true;
              setRemaining(e.data.remainingToday);
            } else if (e.event === 'error') streamError = e.data;
          },
          ctrl.signal,
        );
        if (ctrl.signal.aborted) result = undefined;
        else if (streamError) result = { message: streamError.message };
        else if (!finished) result = { message: 'The reply was cut off. Try again.' };
      } catch (err) {
        // Rejected up front (quota, burst limit, validation): nothing was stored.
        const rejected = err instanceof ApiError && err.status > 0;
        result = { message: errorMessage(err), ...(rejected ? { unsent: question } : {}) };
        if (err instanceof ApiError && err.code === 'AI_QUOTA_EXCEEDED') setRemaining(0);
      } finally {
        if (abort.current === ctrl) abort.current = null;
      }
      setTurn((t) => (t ? { ...t, streaming: false } : t));
      setFailure(result);
      if (!result?.unsent)
        await qc.invalidateQueries({ queryKey: coachKeys.messages(conversationId) });
      void qc.invalidateQueries({ queryKey: coachKeys.conversations });
      setTurn(undefined);
      return result;
    },
    [conversationId, qc],
  );

  const stop = useCallback(() => abort.current?.abort(), []);
  const dismiss = useCallback(() => setFailure(undefined), []);

  return { turn, failure, send, stop, dismiss, remaining, streaming: !!turn?.streaming };
}
