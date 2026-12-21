import type { ReactNode } from 'react';
import { parseBlocks } from './markdownBlocks';

/**
 * Minimal, safe markdown for coach replies: headings, bullet and numbered lists, paragraphs,
 * **bold**, *italic* and `code`. Output is React elements only (never raw HTML), and
 * links are shown as plain text.
 */

function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const token = m[0];
    if (token.startsWith('**')) out.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith('`'))
      out.push(
        <code key={key++} className="rounded bg-muted px-1 py-0.5 text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    else out.push(<em key={key++}>{token.slice(1, -1)}</em>);
    last = m.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  return (
    <div className="space-y-2 leading-relaxed">
      {parseBlocks(source).map((b, i) => {
        switch (b.type) {
          case 'heading':
            return (
              <p key={i} className="pt-1 font-semibold">
                {renderInline(b.text)}
              </p>
            );
          case 'ul':
          case 'ol': {
            const List = b.type;
            return (
              <List
                key={i}
                className={`space-y-1 pl-5 ${b.type === 'ul' ? 'list-disc' : 'list-decimal'}`}
              >
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </List>
            );
          }
          case 'hr':
            return <hr key={i} className="border-border" />;
          default:
            return <p key={i}>{renderInline(b.text)}</p>;
        }
      })}
    </div>
  );
}
