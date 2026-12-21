import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSseParser } from './sse';
import { Markdown } from './markdown';
import { parseBlocks } from './markdownBlocks';

describe('parseBlocks', () => {
  it('splits headings, lists and paragraphs', () => {
    expect(
      parseBlocks(
        '## 📊 From your logs\n- Bench: **60 kg × 8**\n- Squat\n\n1. Rest\n2. Eat\nDone.',
      ),
    ).toEqual([
      { type: 'heading', level: 2, text: '📊 From your logs' },
      { type: 'ul', items: ['Bench: **60 kg × 8**', 'Squat'] },
      { type: 'ol', items: ['Rest', 'Eat'] },
      { type: 'p', text: 'Done.' },
    ]);
  });
});

describe('Markdown', () => {
  it('renders inline formatting as elements and never injects HTML', () => {
    const { container } = render(
      <Markdown source={'Try **3 sets** of *slow* `tempo` reps <img src=x onerror=alert(1)>'} />,
    );
    expect(screen.getByText('3 sets').tagName).toBe('STRONG');
    expect(screen.getByText('slow').tagName).toBe('EM');
    expect(screen.getByText('tempo').tagName).toBe('CODE');
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('createSseParser', () => {
  it('parses events split across chunks and skips heartbeats', () => {
    const parse = createSseParser();
    expect(
      parse(
        'event: meta\ndata: {"userMessageId":"a","assistantMessageId":"b","personalized":true}\n\n: ping\n\nevent: del',
      ),
    ).toEqual([
      { event: 'meta', data: { userMessageId: 'a', assistantMessageId: 'b', personalized: true } },
    ]);
    expect(
      parse(
        'ta\ndata: {"text":"Hi"}\n\nevent: done\ndata: {"usage":{"inputTokens":1,"outputTokens":1},"remainingToday":3}\n\n',
      ),
    ).toEqual([
      { event: 'delta', data: { text: 'Hi' } },
      { event: 'done', data: { usage: { inputTokens: 1, outputTokens: 1 }, remainingToday: 3 } },
    ]);
  });

  it('ignores unknown and malformed events', () => {
    const parse = createSseParser();
    expect(parse('event: other\ndata: {}\n\nevent: delta\ndata: {oops\n\n')).toEqual([]);
  });
});
