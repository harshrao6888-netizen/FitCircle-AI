import { describe, expect, it } from 'vitest';
import { PromptManager, trimHistory } from './PromptManager';
import { DATA_HEADER } from './v1';

const turns = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant',
    content: `message ${i}`,
  }));

describe('trimHistory', () => {
  it('keeps at most the last 12 messages, starting with a user turn', () => {
    const kept = trimHistory(turns(21));
    expect(kept.length).toBe(11);
    expect(kept[0]).toEqual({ role: 'user', content: 'message 10' });
    expect(kept.at(-1)!.content).toBe('message 20');
  });

  it('drops older turns over the token budget but always keeps the question', () => {
    const history = [
      { role: 'user' as const, content: 'a'.repeat(4000) },
      { role: 'assistant' as const, content: 'b'.repeat(4000) },
      { role: 'user' as const, content: 'c'.repeat(8000) },
    ];
    expect(trimHistory(history, 1500)).toEqual([history[2]]);
  });
});

describe('PromptManager', () => {
  const pm = new PromptManager();

  it('adds the data block and summary as data when personalized', () => {
    const req = pm.build({
      context: '{"profile":{}}',
      summary: 'User has a sore knee.',
      history: turns(1),
      maxOutputTokens: 800,
    });
    expect(req.system).toContain(`${DATA_HEADER}\n{"profile":{}}`);
    expect(req.system).toContain('EARLIER_CONVERSATION_SUMMARY');
    expect(req.system).toContain('"User has a sore knee."');
    expect(req.system).not.toContain('General mode');
    expect(req).toMatchObject({
      maxOutputTokens: 800,
      messages: [{ role: 'user', content: 'message 0' }],
    });
    expect(pm.version).toBe('v1');
  });

  it('uses general mode without context', () => {
    const req = pm.build({ history: turns(1), maxOutputTokens: 800 });
    expect(req.system).toContain('General mode');
    expect(req.system).not.toContain(DATA_HEADER);
  });

  it('builds a bounded summary request', () => {
    const req = pm.summaryRequest('old', turns(2));
    expect(req.maxOutputTokens).toBe(300);
    expect(JSON.parse(req.messages[0]!.content)).toMatchObject({ previousSummary: 'old' });
  });
});
