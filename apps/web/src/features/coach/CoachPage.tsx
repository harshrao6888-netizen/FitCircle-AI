import { Bot, ChevronRight, MessageSquarePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useConversations, useCreateConversation, useDeleteConversation } from './api';
import { ModeBadge } from './ModeBadge';
import { QuotaNote } from './QuotaNote';

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function CoachPage() {
  const navigate = useNavigate();
  const conversations = useConversations();
  const create = useCreateConversation();
  const remove = useDeleteConversation();
  const [deleting, setDeleting] = useState<string>();
  const status = conversations.data?.status;
  const items = conversations.data?.items ?? [];

  const startChat = () =>
    create.mutate(undefined, { onSuccess: (c) => navigate(`/coach/${c.conversationId}`) });

  return (
    <>
      <PageHeader
        title="AI Coach"
        subtitle="Answers grounded in your own training data"
        actions={<ModeBadge />}
      />

      {status && !status.available && (
        <Alert variant="error" className="mb-4">
          The coach is unavailable right now. Everything else in the app keeps working.
        </Alert>
      )}
      {create.isError && (
        <Alert variant="error" className="mb-4">
          Could not start a conversation. Try again.
        </Alert>
      )}

      <div className="mb-5 flex items-center justify-between gap-3">
        <Button onClick={startChat} disabled={create.isPending || status?.available === false}>
          <MessageSquarePlus /> New chat
        </Button>
        {status && <QuotaNote remaining={status.remainingToday} limit={status.dailyLimit} />}
      </div>

      {conversations.isPending ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : conversations.isError ? (
        <Alert variant="error">Could not load your conversations.</Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="Ask your coach anything"
          description="Progress on a lift, consistency, your routine, weight trend or nutrition basics. Answers use your logged data, never made-up numbers."
        />
      ) : (
        <ul className="divide-y rounded-xl border">
          {items.map((c) => (
            <li key={c.conversationId} className="flex items-center gap-2 pr-2">
              <Link
                to={`/coach/${c.conversationId}`}
                className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-accent/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.messageCount} messages · {when(c.lastMessageAt ?? c.createdAt)}
                  </p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${c.title}`}
                onClick={() => setDeleting(c.conversationId)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title="Delete conversation?"
        description="The conversation and all its messages are removed permanently."
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting && remove.mutate(deleting, { onSettled: () => setDeleting(undefined) })
        }
      />
    </>
  );
}
