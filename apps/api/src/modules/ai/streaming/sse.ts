import type { Response } from 'express';

/**
 * Server-Sent Events writer: named events with JSON data, a comment heartbeat every 15 s,
 * and an AbortSignal that fires when the client goes away before the stream ends.
 */
export class SseWriter {
  private readonly heartbeat: NodeJS.Timeout;
  private readonly controller = new AbortController();
  private ended = false;

  constructor(
    private readonly res: Response,
    heartbeatMs = 15_000,
  ) {
    res.status(200);
    res.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Disable proxy buffering (nginx) so tokens arrive as they are produced.
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    this.heartbeat = setInterval(() => this.write(': ping\n\n'), heartbeatMs);
    this.heartbeat.unref();
    res.on('close', () => {
      clearInterval(this.heartbeat);
      if (!this.ended) this.controller.abort();
      this.ended = true;
    });
  }

  /** Aborts when the client disconnects. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get open(): boolean {
    return !this.ended;
  }

  send(event: string, data: unknown): void {
    this.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  end(): void {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.heartbeat);
    this.res.end();
  }

  private write(chunk: string) {
    if (!this.ended && !this.res.writableEnded) this.res.write(chunk);
  }
}
