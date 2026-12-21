import { LIMITS, type AiMessage } from '@fitcircle/shared';
import { ArrowLeft, Bot, SearchX, SendHorizontal, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/apiClient';
import { useConversations, useMessages } from './api';
import { Markdown } from './markdown';
import { ModeBadge } from './ModeBadge';
import { QuotaNote } from './QuotaNote';
import { useCoachChat } from './useCoachChat';

const EXAMPLES = [
  'Is my bench press improving?',
  'How consistent have I been this month?',
  'How can I improve my current routine?',
  'Am I on track for my weight goal?',
];

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 whitespace-pre-wrap text-primary-foreground">
        {text}
      </p>
    </div>
  );
}

function CoachBubble({ text, note }: { text: string; note?: string }) {
  return (
    <div className="flex gap-2">
      <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-muted">
        <Bot className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 max-w-[85%] rounded-2xl rounded-tl-sm border bg-card px-4 py-3 text-sm">
        {text ? <Markdown source={text} /> : null}
        {note && <p className="mt-2 text-xs text-muted-foreground italic">{note}</p>}
      </div>
    </div>
  );
}

function StoredMessage({ m }: { m: AiMessage }) {
  if (m.role === 'user') return <UserBubble text={m.content} />;
  if (m.status === 'error')
    return <CoachBubble text="" note="The coach couldn't answer this one." />;
  return (
    <CoachBubble
      text={m.content}
      note={m.status === 'partial' ? 'This reply was interrupted.' : undefined}
    />
  );
}

export function ChatPage() {
  const { id = '' } = useParams();
  // A fresh chat state (stream, draft, errors) for each conversation.
  return <Chat key={id} id={id} />;
}

function Chat({ id }: { id: string }) {
  const messages = useMessages(id);
  const conversations = useConversations();
  const chat = useCoachChat(id);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const conversation = conversations.data?.items.find((c) => c.conversationId === id);
  const status = conversations.data?.status;
  const remaining = chat.remaining ?? status?.remainingToday;
  const ordered = useMemo(
    () => (messages.data?.pages.flatMap((p) => p.items) ?? []).slice().reverse(),
    [messages.data],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [ordered.length, chat.turn?.reply, chat.failure]);

  const notFound = messages.error instanceof ApiError && messages.error.status === 404;
  if (notFound)
    return (
      <EmptyState
        icon={SearchX}
        title="Conversation not found"
        description="It may have been deleted."
        action={
          <Button asChild variant="outline">
            <Link to="/coach">Back to the coach</Link>
          </Button>
        }
      />
    );

  const unavailable = status?.available === false;
  const outOfMessages = remaining === 0;
  const text = draft.trim();
  const canSend = !!text && !chat.streaming && !unavailable && !outOfMessages;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    setDraft('');
    // A question rejected before it was stored goes back into the composer.
    void chat.send(text).then((f) => f?.unsent && setDraft((d) => d || f.unsent!));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on devices with a physical keyboard; Shift+Enter adds a line.
    if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      window.matchMedia?.('(pointer: fine)').matches
    ) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1">
            <Link to="/coach">
              <ArrowLeft /> Conversations
            </Link>
          </Button>
          <h1 className="truncate text-xl font-bold tracking-tight">
            {conversation?.title ?? 'Chat'}
          </h1>
        </div>
        <ModeBadge />
      </div>

      {unavailable && (
        <Alert variant="error" className="mb-4">
          The coach is unavailable right now. Everything else in the app keeps working.
        </Alert>
      )}

      <div className="flex-1 space-y-4" aria-live="polite" aria-busy={chat.streaming}>
        {messages.hasNextPage && (
          <div className="text-center">
            <Button
              variant="ghost"
              size="sm"
              disabled={messages.isFetchingNextPage}
              onClick={() => void messages.fetchNextPage()}
            >
              Load earlier messages
            </Button>
          </div>
        )}

        {messages.isPending ? (
          <div className="space-y-3">
            <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
            <Skeleton className="h-24 w-4/5 rounded-2xl" />
          </div>
        ) : messages.isError ? (
          <Alert variant="error">Could not load this conversation.</Alert>
        ) : ordered.length === 0 && !chat.turn ? (
          <div className="py-6 text-center">
            <Bot className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden />
            <p className="mb-4 text-sm text-muted-foreground">
              Ask about your training, progress or nutrition basics. For example:
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((q) => (
                <Button key={q} variant="outline" size="sm" onClick={() => setDraft(q)}>
                  {q}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          ordered.map((m) => <StoredMessage key={m.messageId} m={m} />)
        )}

        {chat.turn && (
          <>
            <UserBubble text={chat.turn.question} />
            {chat.turn.reply ? (
              <CoachBubble text={chat.turn.reply} />
            ) : (
              <CoachBubble text="" note="Thinking…" />
            )}
          </>
        )}

        {chat.failure && (
          <Alert variant="error" className="flex items-center justify-between gap-3">
            <span>{chat.failure.message}</span>
            <Button variant="ghost" size="sm" onClick={chat.dismiss}>
              Dismiss
            </Button>
          </Alert>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={submit}
        className="sticky bottom-24 mt-4 rounded-2xl border bg-background p-2 shadow-sm focus-within:ring-[3px] focus-within:ring-ring/50 lg:bottom-4"
      >
        <label htmlFor="coach-message" className="sr-only">
          Message the coach
        </label>
        <textarea
          id="coach-message"
          rows={2}
          maxLength={LIMITS.aiMessageMaxChars}
          placeholder={outOfMessages ? 'Daily limit reached' : 'Ask your coach…'}
          disabled={unavailable || outOfMessages}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          className="w-full resize-none bg-transparent px-2 py-1 text-base outline-none disabled:opacity-60 md:text-sm"
        />
        <div className="flex items-center justify-between gap-2 px-1">
          {remaining !== undefined && status ? (
            <QuotaNote remaining={remaining} limit={status.dailyLimit} />
          ) : (
            <span />
          )}
          {chat.streaming ? (
            <Button type="button" variant="outline" size="sm" onClick={chat.stop}>
              <Square /> Stop
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={!canSend}>
              <SendHorizontal /> Send
            </Button>
          )}
        </div>
      </form>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        The coach can make mistakes and isn't medical advice.
      </p>
    </div>
  );
}
