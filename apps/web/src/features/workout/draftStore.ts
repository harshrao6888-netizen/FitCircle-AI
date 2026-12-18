import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { WorkoutDraft } from './session';

interface DraftState {
  draft: WorkoutDraft | null;
  setDraft: (draft: WorkoutDraft) => void;
  clearDraft: (sessionId?: string) => void;
}

/**
 * Device copy of the active workout: a safety net for refreshes, crashes and lost connections.
 * Small (one session), so localStorage is enough.
 */
export const useDraftStore = create<DraftState>()(
  persist(
    (set) => ({
      draft: null,
      setDraft: (draft) => set({ draft }),
      clearDraft: (sessionId) =>
        set((s) => (!sessionId || s.draft?.session.sessionId === sessionId ? { draft: null } : s)),
    }),
    { name: 'fitcircle-workout-draft', version: 1 },
  ),
);
