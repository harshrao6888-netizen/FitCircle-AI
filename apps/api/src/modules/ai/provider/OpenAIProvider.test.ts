import type OpenAI from 'openai';
import { APIConnectionError, APIError } from 'openai';
import { describe, expect, it } from 'vitest';
import type { AIStreamEvent } from './AIProvider';
import { classifyError, OpenAIProvider } from './OpenAIProvider';

const fakeClient = (events: unknown[] | Error, captured: unknown[] = []) =>
  ({
    responses: {
      create: async (body: unknown) => {
        captured.push(body);
        if (events instanceof Error) throw events;
        return (async function* () {
          yield* events;
        })();
      },
    },
  }) as unknown as OpenAI;

const collect = async (p: OpenAIProvider) => {
  const out: AIStreamEvent[] = [];
  for await (const e of p.streamChat({
    system: 'sys',
    messages: [{ role: 'user', content: 'hi' }],
    maxOutputTokens: 100,
    signal: new AbortController().signal,
  }))
    out.push(e);
  return out;
};

describe('OpenAIProvider', () => {
  it('streams deltas and usage from the Responses API without storing the conversation', async () => {
    const captured: unknown[] = [];
    const p = new OpenAIProvider(
      'k',
      'configured-model',
      fakeClient(
        [
          { type: 'response.created' },
          { type: 'response.output_text.delta', delta: 'Hel' },
          { type: 'response.output_text.delta', delta: 'lo' },
          {
            type: 'response.completed',
            response: {
              model: 'configured-model-2026',
              usage: { input_tokens: 12, output_tokens: 3 },
            },
          },
        ],
        captured,
      ),
    );
    expect(await collect(p)).toEqual([
      { type: 'delta', text: 'Hel' },
      { type: 'delta', text: 'lo' },
      { type: 'done', usage: { inputTokens: 12, outputTokens: 3 }, model: 'configured-model-2026' },
    ]);
    expect(captured[0]).toMatchObject({
      model: 'configured-model',
      instructions: 'sys',
      input: [{ role: 'user', content: 'hi' }],
      max_output_tokens: 100,
      stream: true,
      store: false,
    });
  });

  it('maps failures to error events', async () => {
    const failed = new OpenAIProvider(
      'k',
      'm',
      fakeClient([{ type: 'response.failed', response: {} }]),
    );
    expect(await collect(failed)).toEqual([
      { type: 'error', code: 'UNAVAILABLE', message: 'Provider response failed' },
    ]);
    const thrown = new OpenAIProvider(
      'k',
      'm',
      fakeClient(new APIConnectionError({ message: 'x' })),
    );
    expect((await collect(thrown))[0]).toMatchObject({ type: 'error', code: 'UNAVAILABLE' });
  });

  it('classifies HTTP errors without echoing provider messages', () => {
    const err = (status: number) =>
      APIError.generate(status, { message: 'secret detail' }, 'x', new Headers());
    expect(classifyError(err(429))).toEqual({
      code: 'RATE_LIMITED',
      message: 'Provider rate limit',
    });
    expect(classifyError(err(400)).code).toBe('BAD_REQUEST');
    expect(classifyError(err(500)).message).not.toContain('secret');
  });
});
