/** Block-level parsing for the coach's minimal markdown (see markdown.tsx). */

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'p'; text: string }
  | { type: 'hr' };

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (!line) flush();
    else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flush();
      blocks.push({ type: 'hr' });
    } else if (heading) {
      flush();
      blocks.push({
        type: 'heading',
        level: Math.min(heading[1]!.length, 3) as 1 | 2 | 3,
        text: heading[2]!,
      });
    } else if (bullet || numbered) {
      flush();
      const type = bullet ? 'ul' : 'ol';
      const text = (bullet ?? numbered)![1]!;
      const last = blocks.at(-1);
      if (last?.type === type) last.items.push(text);
      else blocks.push({ type, items: [text] });
    } else {
      const last = blocks.at(-1);
      // A wrapped line continues the previous list item.
      if (!para.length && (last?.type === 'ul' || last?.type === 'ol') && raw.startsWith(' '))
        last.items[last.items.length - 1] += ` ${line}`;
      else para.push(line);
    }
  }
  flush();
  return blocks;
}
