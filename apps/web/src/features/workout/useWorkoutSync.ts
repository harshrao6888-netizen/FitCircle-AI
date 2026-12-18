import type { WorkoutSession } from '@fitcircle/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { saveWorkout } from './api';
import { useDraftStore } from './draftStore';
import { toUpdateBody } from './session';
import { WorkoutSyncEngine } from './syncEngine';

export type { SyncStatus } from './syncEngine';

/** React binding for the autosave engine plus app-lifecycle hooks (background, close). */
export function useWorkoutSync(userId: string, initial: WorkoutSession, initiallyDirty: boolean) {
  const [engine] = useState(
    () =>
      new WorkoutSyncEngine(initial, initiallyDirty, {
        save: (s) => saveWorkout(s.sessionId, toUpdateBody(s)),
        persist: (session, dirty) =>
          useDraftStore
            .getState()
            .setDraft({ userId, session, baseVersion: session.version, dirty }),
      }),
  );
  const state = useSyncExternalStore(engine.subscribe, engine.getState);

  useEffect(() => {
    // Resend a draft that was newer than the server when the page loaded.
    if (engine.isDirty()) void engine.flush();
    const onHide = () => {
      if (document.visibilityState === 'hidden') void engine.flush();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (engine.isDirty()) e.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      engine.dispose();
    };
  }, [engine]);

  return {
    ...state,
    update: engine.update,
    flush: engine.flush,
    resolve: engine.resolve,
    isDirty: engine.isDirty,
    current: engine.current,
  };
}
