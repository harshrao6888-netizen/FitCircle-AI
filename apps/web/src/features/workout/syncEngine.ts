import type { WorkoutSession } from '@fitcircle/shared';
import { ApiError } from '@/services/apiClient';

export type SyncStatus =
  'saved' | 'pending' | 'saving' | 'offline' | 'conflict' | 'error' | 'ended';

export interface SyncState {
  session: WorkoutSession;
  status: SyncStatus;
  lastError?: string;
}

export interface SyncDeps {
  save: (session: WorkoutSession) => Promise<WorkoutSession>;
  /** Write the local draft (called on every change). */
  persist: (session: WorkoutSession, dirty: boolean) => void;
  delayMs?: number;
  retryMs?: number;
}

/**
 * Working copy of the active workout with debounced, serialized autosave
 * (docs/ARCHITECTURE.md §5.1): at most one request in flight, the latest state saved after it.
 * Plain class so it can be tested without React; `useWorkoutSync` subscribes to it.
 */
export class WorkoutSyncEngine {
  private state: SyncState;
  private dirty: boolean;
  private inFlight: Promise<void> | null = null;
  private queued = false;
  private halted = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private readonly delayMs: number;
  private readonly retryMs: number;

  constructor(
    initial: WorkoutSession,
    initiallyDirty: boolean,
    private readonly deps: SyncDeps,
  ) {
    this.dirty = initiallyDirty;
    this.state = { session: initial, status: initiallyDirty ? 'pending' : 'saved' };
    this.delayMs = deps.delayMs ?? 1500;
    this.retryMs = deps.retryMs ?? 5000;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getState = () => this.state;
  isDirty = () => this.dirty;
  current = () => this.state.session;

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Apply an edit: update the working copy and draft now, save to the server shortly. */
  update = (fn: (s: WorkoutSession) => WorkoutSession) => {
    const next = fn(this.state.session);
    if (next === this.state.session) return;
    this.dirty = true;
    this.deps.persist(next, true);
    if (this.halted) return this.set({ session: next });
    this.set({ session: next, status: this.state.status === 'offline' ? 'offline' : 'pending' });
    this.schedule(this.delayMs);
  };

  /** Save now (or wait for the save in flight and the one queued after it). */
  flush = async (): Promise<void> => {
    clearTimeout(this.timer);
    if (this.inFlight) {
      this.queued = true;
      return this.inFlight;
    }
    if (!this.dirty || this.halted) return;
    this.inFlight = this.send();
    return this.inFlight;
  };

  private async send(): Promise<void> {
    const sent = this.state.session;
    this.set({ status: 'saving' });
    try {
      const saved = await this.deps.save(sent);
      // Edits made while the request was in flight stay dirty, rebased on the new version.
      const unchanged = this.state.session === sent;
      const next = unchanged ? saved : { ...this.state.session, version: saved.version };
      this.dirty = !unchanged;
      if (!unchanged) this.queued = true;
      this.deps.persist(next, this.dirty);
      this.set({ session: next, status: unchanged ? 'saved' : 'pending', lastError: undefined });
    } catch (err) {
      const e = err instanceof ApiError ? err : undefined;
      if (e?.code === 'VERSION_CONFLICT') {
        this.halted = true;
        this.set({ status: 'conflict' });
      } else if (e?.code === 'INVALID_STATE' || e?.status === 404) {
        this.halted = true;
        this.set({ status: 'ended' });
      } else if (e && e.status >= 400 && e.status < 500 && e.status !== 429) {
        this.halted = true;
        this.set({ status: 'error', lastError: e.message });
      } else {
        // Network, rate limit or server error: keep the draft and retry.
        this.set({ status: 'offline' });
        this.schedule(this.retryMs);
      }
    } finally {
      this.inFlight = null;
    }
    if (this.queued && !this.halted) {
      this.queued = false;
      await this.flush();
    }
  }

  /** Replace the working copy (conflict resolution). `keepEdits` re-sends it on top of its version. */
  resolve = (next: WorkoutSession, keepEdits: boolean) => {
    this.halted = false;
    this.dirty = keepEdits;
    this.deps.persist(next, keepEdits);
    this.set({ session: next, status: keepEdits ? 'pending' : 'saved', lastError: undefined });
    if (keepEdits) void this.flush();
  };

  dispose() {
    clearTimeout(this.timer);
    this.listeners.clear();
  }
}
