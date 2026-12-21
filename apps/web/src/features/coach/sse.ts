import type {
  AiStreamDelta,
  AiStreamDone,
  AiStreamError,
  AiStreamMeta,
  ApiErrorBody,
} from '@fitcircle/shared';
import { getEnv } from '@/config/env';
import { ApiError } from '@/services/apiClient';
import { getAccessToken } from '@/services/auth';

export type CoachEvent =
  | { event: 'meta'; data: AiStreamMeta }
  | { event: 'delta'; data: AiStreamDelta }
  | { event: 'done'; data: AiStreamDone }
  | { event: 'error'; data: AiStreamError };

const KNOWN = new Set(['meta', 'delta', 'done', 'error']);

/**
 * Incremental SSE parser: feed text chunks, get complete events back.
 * Comment lines (heartbeats) and unknown events are ignored.
 */
export function createSseParser() {
  let buffer = '';
  return (chunk: string): CoachEvent[] => {
    buffer += chunk.replace(/\r\n/g, '\n');
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    const events: CoachEvent[] = [];
    for (const block of blocks) {
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith(':')) continue;
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      if (!KNOWN.has(event) || !data.length) continue;
      try {
        events.push({ event, data: JSON.parse(data.join('\n')) } as CoachEvent);
      } catch {
        // Ignore a malformed event rather than breaking the stream.
      }
    }
    return events;
  };
}

/**
 * POST a message and stream the coach's reply. EventSource can't send an Authorization
 * header, so this reads the SSE response body from fetch. Errors before the stream
 * starts (quota, validation, ownership) reject with ApiError.
 */
export async function streamCoachReply(
  conversationId: string,
  content: string,
  onEvent: (e: CoachEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const token = await getAccessToken();
  let res: Response;
  try {
    res = await fetch(`${getEnv().VITE_API_BASE_URL}/ai/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ content }),
      signal,
    });
  } catch {
    if (signal.aborted) return;
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Check your connection.');
  }

  if (!res.ok || !res.body) {
    const json = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(
      res.status,
      json?.error.code ?? 'INTERNAL',
      json?.error.message ?? `Request failed (${res.status})`,
      json?.error.details,
      json?.error.requestId,
    );
  }

  const parse = createSseParser();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const e of parse(value)) onEvent(e);
    }
  } catch {
    if (signal.aborted) return;
    throw new ApiError(0, 'NETWORK_ERROR', 'The connection dropped while the coach was answering.');
  }
}
