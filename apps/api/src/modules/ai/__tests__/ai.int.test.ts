import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { ulid } from 'ulid';
import { integrationApp, ONBOARDING } from '../../../test/db';
import type { AIService } from '../AIService';
import { DATA_HEADER } from '../prompts/v1';
import { MockAIProvider } from '../provider/MockAIProvider';

const api = '/api/v1';
const provider = new MockAIProvider();
const { app, bearer, db, tokenFor } = integrationApp('ai', { deps: { aiProvider: provider } });

interface SseEvent {
  event: string;
  data: Record<string, unknown>;
}

const parseSse = (raw: string): SseEvent[] =>
  raw
    .split('\n\n')
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.+)$/m.exec(block)?.[1];
      return event && data ? { event, data: JSON.parse(data) } : undefined;
    })
    .filter((e): e is SseEvent => !!e);

/** POST a message; returns the HTTP status, SSE events (on 200) or the JSON body. */
async function ask(target: Express, user: string, conversationId: string, content: string) {
  const res = await request(target)
    .post(`${api}/ai/conversations/${conversationId}/messages`)
    .set(bearer(user))
    .send({ content })
    .buffer(true)
    .parse((r, cb) => {
      let d = '';
      r.setEncoding('utf8');
      r.on('data', (c: string) => (d += c));
      r.on('end', () => cb(null, d));
    });
  const raw = res.body as string;
  return {
    status: res.status,
    headers: res.headers,
    events: res.status === 200 ? parseSse(raw) : [],
    json: res.status === 200 ? undefined : JSON.parse(raw),
  };
}

const onboard = (target: Express, user: string) =>
  request(target).patch(`${api}/profile`).set(bearer(user)).send(ONBOARDING);

const newConversation = async (user: string, title?: string) =>
  (
    await request(app)
      .post(`${api}/ai/conversations`)
      .set(bearer(user))
      .send(title ? { title } : {})
  ).body.data.conversationId as string;

const messages = async (user: string, id: string) =>
  (await request(app).get(`${api}/ai/conversations/${id}/messages`).set(bearer(user))).body.data;

const status = async (user: string) =>
  (await request(app).get(`${api}/ai/conversations`).set(bearer(user))).body.meta;

const lastCall = () => provider.calls.at(-1)!;

describe('AI coach API', () => {
  beforeAll(async () => {
    for (const u of [
      'owner',
      'other',
      'general',
      'consent',
      'quota',
      'burst',
      'fail',
      'abort',
      'memory',
    ])
      await onboard(app, u);
  });

  it('creates, lists and deletes conversations; streams a reply and stores both messages', async () => {
    provider.options = {};
    const id = await newConversation('owner');
    expect((await status('owner')).remainingToday).toBe(20);

    const res = await ask(app, 'owner', id, 'How many rest days should I take?');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    const names = res.events.map((e) => e.event);
    expect(names[0]).toBe('meta');
    expect(names.at(-1)).toBe('done');
    expect(names.filter((n) => n === 'delta').length).toBeGreaterThan(1);
    const text = res.events
      .filter((e) => e.event === 'delta')
      .map((e) => e.data.text)
      .join('');
    expect(res.events.at(-1)!.data).toMatchObject({ remainingToday: 19 });

    const list = await request(app).get(`${api}/ai/conversations`).set(bearer('owner'));
    expect(list.body.meta).toMatchObject({ available: true, dailyLimit: 20, remainingToday: 19 });
    expect(list.body.data[0]).toMatchObject({
      conversationId: id,
      title: 'How many rest days should I take?',
      messageCount: 2,
    });

    const msgs = await messages('owner', id);
    expect(msgs.map((m: { role: string }) => m.role)).toEqual(['assistant', 'user']);
    expect(msgs[0]).toMatchObject({ status: 'complete', content: text });

    expect(
      (await request(app).delete(`${api}/ai/conversations/${id}`).set(bearer('owner'))).status,
    ).toBe(204);
    expect(
      (await request(app).get(`${api}/ai/conversations/${id}/messages`).set(bearer('owner')))
        .status,
    ).toBe(404);
  });

  it("returns 404 for another user's conversation and never charges their quota", async () => {
    const id = await newConversation('owner', 'Private');
    const before = provider.calls.length;
    expect((await ask(app, 'other', id, 'hi')).status).toBe(404);
    expect(
      (await request(app).get(`${api}/ai/conversations/${id}/messages`).set(bearer('other')))
        .status,
    ).toBe(404);
    expect(
      (await request(app).delete(`${api}/ai/conversations/${id}`).set(bearer('other'))).status,
    ).toBe(404);
    expect(provider.calls.length).toBe(before);
    expect((await status('other')).remainingToday).toBe(20);
    expect(
      (await request(app).get(`${api}/ai/conversations`).set(bearer('other'))).body.data,
    ).toEqual([]);
    // A cursor from another partition is rejected.
    const foreign = Buffer.from(JSON.stringify({ userId: 'owner', conversationId: id })).toString(
      'base64url',
    );
    expect(
      (await request(app).get(`${api}/ai/conversations?cursor=${foreign}`).set(bearer('other')))
        .status,
    ).toBe(400);
  });

  it('sends no personal data without consent (general mode)', async () => {
    provider.options = {};
    const id = await newConversation('general');
    const res = await ask(app, 'general', id, 'Is my weight going down?');
    expect(res.events[0]!.data).toMatchObject({ personalized: false });
    const call = lastCall();
    const sent = call.system + JSON.stringify(call.messages);
    expect(call.system).not.toContain(DATA_HEADER);
    expect(call.system).not.toContain('"profile"');
    expect(call.system).toContain('General mode');
    for (const personal of ['62.5', 'Asha', 'Vegetarian', 'Intermediate', '165', 'Asia/Kolkata'])
      expect(sent).not.toContain(personal);
    expect(call.messages).toEqual([{ role: 'user', content: 'Is my weight going down?' }]);
  });

  it('includes computed context in the user’s units once consent is granted', async () => {
    provider.options = {};
    await request(app)
      .patch(`${api}/profile`)
      .set(bearer('consent'))
      .send({ aiConsent: { granted: true } });
    const id = await newConversation('consent');
    const res = await ask(app, 'consent', id, 'How is my weight loss going?');
    expect(res.events[0]!.data).toMatchObject({ personalized: true });
    const { system } = lastCall();
    expect(system).toContain(DATA_HEADER);
    expect(system).toContain('"weight_trend"');
    expect(system).toContain('62.5 kg');
    expect(system).toContain('"target":"60 kg"');
    // Excluded identifiers
    for (const secret of ['Asha', 'consent', 'Asia/Kolkata', tokenFor('consent')])
      expect(system).not.toContain(secret);

    const stored = await db.doc.send(
      new GetCommand({
        TableName: db.tables.AIMessages,
        Key: {
          conversationId: id,
          messageId: (res.events[0]!.data as { assistantMessageId: string }).assistantMessageId,
        },
      }),
    );
    expect(stored.Item).toMatchObject({
      status: 'complete',
      provider: 'mock',
      model: 'mock',
      promptVersion: 'v1',
      contextSections: ['profile', 'weight_trend'],
    });
    expect(stored.Item!.usage.inputTokens).toBeGreaterThan(0);

    const user = await db.doc.send(
      new GetCommand({ TableName: db.tables.Users, Key: { userId: 'consent' } }),
    );
    expect(user.Item!.aiUsage).toMatchObject({ messages: 1 });
    expect(user.Item!.aiUsage.inputTokens).toBeGreaterThan(0);
  });

  it('enforces the daily quota (21st message → 429) and resets on a new day', async () => {
    provider.options = {};
    const id = await newConversation('quota');
    expect((await ask(app, 'quota', id, 'first')).status).toBe(200);
    const today = (
      await db.doc.send(new GetCommand({ TableName: db.tables.Users, Key: { userId: 'quota' } }))
    ).Item!.aiUsage.day as string;
    const setUsage = (day: string, n: number) =>
      db.doc.send(
        new UpdateCommand({
          TableName: db.tables.Users,
          Key: { userId: 'quota' },
          UpdateExpression: 'SET aiUsage = :u',
          ExpressionAttributeValues: {
            ':u': { day, messages: n, inputTokens: 0, outputTokens: 0 },
          },
        }),
      );

    await setUsage(today, 20);
    const before = provider.calls.length;
    const blocked = await ask(app, 'quota', id, 'twenty-first');
    expect(blocked.status).toBe(429);
    expect(blocked.json.error.code).toBe('AI_QUOTA_EXCEEDED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(provider.calls.length).toBe(before);
    expect((await messages('quota', id)).length).toBe(2);

    await setUsage('2000-01-01', 20);
    const next = await ask(app, 'quota', id, 'new day');
    expect(next.status).toBe(200);
    expect(next.events.at(-1)!.data).toMatchObject({ remainingToday: 19 });
  });

  it('limits bursts to 5 messages a minute', async () => {
    provider.options = {};
    const id = await newConversation('burst');
    for (let i = 0; i < 5; i++) expect((await ask(app, 'burst', id, `q${i}`)).status).toBe(200);
    const res = await ask(app, 'burst', id, 'one too many');
    expect(res.status).toBe(429);
    expect(res.json.error.code).toBe('RATE_LIMITED');
  });

  it('refunds the quota when the provider fails before any text, and retries once', async () => {
    const id = await newConversation('fail');
    provider.options = { failAfterChunks: 0 };
    const before = provider.calls.length;
    const res = await ask(app, 'fail', id, 'hello?');
    expect(provider.calls.length).toBe(before + 2); // one retry
    expect(res.events.map((e) => e.event)).toEqual(['meta', 'error']);
    expect(res.events[1]!.data).toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect((await status('fail')).remainingToday).toBe(20);
    const [reply] = await messages('fail', id);
    expect(reply).toMatchObject({ role: 'assistant', status: 'error', content: '' });

    // Rate limits from the provider are not retried.
    provider.options = { failAfterChunks: 0, failCode: 'RATE_LIMITED' };
    const busy = await ask(app, 'fail', id, 'again?');
    expect(busy.events[1]!.data).toMatchObject({ code: 'RATE_LIMITED' });

    // A failure mid-stream keeps the partial reply and the quota charge.
    provider.options = { failAfterChunks: 3 };
    const partial = await ask(app, 'fail', id, 'and now?');
    expect(partial.events.at(-1)).toMatchObject({ event: 'error', data: { partial: true } });
    expect((await messages('fail', id))[0]).toMatchObject({ status: 'partial' });
    expect((await status('fail')).remainingToday).toBe(19);
    // The failed reply is not sent back to the model as history.
    provider.options = {};
    await ask(app, 'fail', id, 'last one');
    expect(lastCall().messages.some((m) => m.role === 'assistant' && m.content === '')).toBe(false);
  });

  it('saves a partial reply when the client disconnects mid-stream', async () => {
    provider.options = { reply: 'word '.repeat(200), chunkDelayMs: 10 };
    const id = await newConversation('abort');
    const server = createServer(app).listen(0);
    const { port } = server.address() as AddressInfo;
    await new Promise<void>((resolve, reject) => {
      const req = httpRequest(
        {
          port,
          method: 'POST',
          path: `${api}/ai/conversations/${id}/messages`,
          headers: { ...bearer('abort'), 'Content-Type': 'application/json' },
        },
        (res) => {
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            if (chunk.includes('event: delta')) {
              req.destroy();
              resolve();
            }
          });
        },
      );
      req.on('error', () => undefined);
      req.end(JSON.stringify({ content: 'Tell me a long story' }));
      setTimeout(() => reject(new Error('no delta received')), 5000);
    });
    let reply: { status: string; content: string } | undefined;
    for (let i = 0; i < 50 && !reply; i++) {
      await new Promise((r) => setTimeout(r, 50));
      reply = (await messages('abort', id)).find((m: { role: string }) => m.role === 'assistant');
    }
    server.close();
    expect(reply?.status).toBe('partial');
    expect(reply!.content.length).toBeGreaterThan(0);
    expect(reply!.content.length).toBeLessThan('word '.repeat(200).length);
  });

  it('keeps 12 recent messages and folds older ones into a rolling summary', async () => {
    provider.options = {};
    const id = await newConversation('memory');
    const base = Date.now() - 60_000;
    for (let i = 0; i < 16; i++)
      await db.doc.send(
        new PutCommand({
          TableName: db.tables.AIMessages,
          Item: {
            conversationId: id,
            userId: 'memory',
            messageId: ulid(base + i),
            role: i % 2 ? 'assistant' : 'user',
            content: `old message ${i}`,
            status: 'complete',
            createdAt: new Date(base + i).toISOString(),
          },
        }),
      );
    await ask(app, 'memory', id, 'What did we talk about?');
    expect(lastCall().messages.length).toBeLessThanOrEqual(12);
    expect(lastCall().messages.at(-1)).toEqual({
      role: 'user',
      content: 'What did we talk about?',
    });

    await (app.locals.ai as AIService).idle();
    const conv = await db.doc.send(
      new GetCommand({
        TableName: db.tables.AIConversations,
        Key: { userId: 'memory', conversationId: id },
      }),
    );
    expect(conv.Item!.summary).toContain('Summary (mock)');
    expect(conv.Item!.summarizedThroughMessageId).toBeDefined();

    await ask(app, 'memory', id, 'And now?');
    expect(lastCall().system).toContain('EARLIER_CONVERSATION_SUMMARY');
  });

  it('validates input', async () => {
    const id = await newConversation('owner');
    expect((await ask(app, 'owner', id, '')).status).toBe(400);
    expect((await ask(app, 'owner', id, 'x'.repeat(2001))).status).toBe(400);
    expect((await ask(app, 'owner', 'not-an-id', 'hi')).status).toBe(400);
    expect(
      (
        await request(app)
          .post(`${api}/ai/conversations/${id}/messages`)
          .set(bearer('owner'))
          .send({ content: 'hi', userId: 'other' })
      ).status,
    ).toBe(400);
  });
});

describe('AI coach when the provider is not configured', () => {
  const ctx = integrationApp('ai-off', { deps: { aiProvider: null } });

  it('answers AI_UNAVAILABLE while the rest of the API keeps working', async () => {
    await onboard(ctx.app, 'user');
    const created = await request(ctx.app)
      .post(`${api}/ai/conversations`)
      .set(ctx.bearer('user'))
      .send({});
    expect(created.status).toBe(201);
    const list = await request(ctx.app).get(`${api}/ai/conversations`).set(ctx.bearer('user'));
    expect(list.body.meta).toMatchObject({ available: false });
    const res = await request(ctx.app)
      .post(`${api}/ai/conversations/${created.body.data.conversationId}/messages`)
      .set(ctx.bearer('user'))
      .send({ content: 'hi' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect((await request(ctx.app).get(`${api}/profile`).set(ctx.bearer('user'))).status).toBe(200);
    expect((await request(ctx.app).get(`${api}/routines`).set(ctx.bearer('user'))).status).toBe(
      200,
    );
  });
});
