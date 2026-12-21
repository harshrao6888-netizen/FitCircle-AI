import type { AiConversation, AiMessage, AiStatus, PageMeta } from '@fitcircle/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '@/services/api';

export const coachKeys = {
  all: ['coach'] as const,
  conversations: ['coach', 'conversations'] as const,
  messages: (id: string) => ['coach', 'messages', id] as const,
};

/** Recent conversations plus availability and today's remaining messages. */
export function useConversations() {
  return useQuery({
    queryKey: coachKeys.conversations,
    queryFn: async () => {
      const res = await getApi().get<AiConversation[]>('/ai/conversations?limit=50');
      return { items: res.data, status: res.meta as unknown as AiStatus & PageMeta };
    },
  });
}

/** Messages newest first, in pages; the chat shows them oldest first. */
export function useMessages(conversationId: string) {
  return useInfiniteQuery({
    queryKey: coachKeys.messages(conversationId),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '30', ...(pageParam ? { cursor: pageParam } : {}) });
      const res = await getApi().get<AiMessage[]>(
        `/ai/conversations/${conversationId}/messages?${qs}`,
      );
      return { items: res.data, nextCursor: res.meta?.nextCursor };
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useCreateConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => (await getApi().post<AiConversation>('/ai/conversations')).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: coachKeys.conversations }),
  });
}

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getApi().delete(`/ai/conversations/${id}`),
    onSuccess: (_r, id) => {
      qc.removeQueries({ queryKey: coachKeys.messages(id) });
      void qc.invalidateQueries({ queryKey: coachKeys.conversations });
    },
  });
}
