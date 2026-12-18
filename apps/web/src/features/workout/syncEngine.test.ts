import type { WorkoutSession } from '@fitcircle/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiClient';
import { WorkoutSyncEngine } from './syncEngine';

const base = {
  sessionId: 'S1',
  status: 'in_progress',
  startedAt: 't',
  localDate: '2026-12-18',
  exercises: [],
  version: 1,
  createdAt: 't',
  updatedAt: 't',
} as WorkoutSession;

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('WorkoutSyncEngine', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = (save: (s: WorkoutSession) => Promise<WorkoutSession>) => {
    const persist = vi.fn();
    const engine = new WorkoutSyncEngine(base, false, {
      save,
      persist,
      delayMs: 1000,
      retryMs: 5000,
    });
    return { engine, persist };
  };

  it('writes the draft immediately and saves once after the debounce', async () => {
    const save = vi.fn(async (s: WorkoutSession) => ({ ...s, version: s.version + 1 }));
    const { engine, persist } = setup(save);
    engine.update((s) => ({ ...s, notes: 'a' }));
    engine.update((s) => ({ ...s, notes: 'ab' }));
    expect(persist).toHaveBeenLastCalledWith(expect.objectContaining({ notes: 'ab' }), true);
    expect(engine.getState().status).toBe('pending');
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(engine.getState()).toMatchObject({
      status: 'saved',
      session: { version: 2, notes: 'ab' },
    });
    expect(engine.isDirty()).toBe(false);
  });

  it('keeps one request in flight and sends edits made meanwhile on the new version', async () => {
    const first = deferred<WorkoutSession>();
    const save = vi
      .fn<(s: WorkoutSession) => Promise<WorkoutSession>>()
      .mockReturnValueOnce(first.promise)
      .mockImplementation(async (s) => ({ ...s, version: s.version + 1 }));
    const { engine } = setup(save);

    engine.update((s) => ({ ...s, notes: 'one' }));
    const flushing = engine.flush();
    engine.update((s) => ({ ...s, notes: 'two' }));
    void engine.flush();
    expect(save).toHaveBeenCalledTimes(1);

    first.resolve({ ...base, notes: 'one', version: 2 });
    await flushing;
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]![0]).toMatchObject({ notes: 'two', version: 2 });
    expect(engine.getState()).toMatchObject({
      status: 'saved',
      session: { notes: 'two', version: 3 },
    });
  });

  it('stops on a version conflict until resolved', async () => {
    const save = vi
      .fn<(s: WorkoutSession) => Promise<WorkoutSession>>()
      .mockRejectedValueOnce(new ApiError(409, 'VERSION_CONFLICT', 'conflict'))
      .mockImplementation(async (s) => ({ ...s, version: s.version + 1 }));
    const { engine } = setup(save);
    engine.update((s) => ({ ...s, notes: 'mine' }));
    await engine.flush();
    expect(engine.getState().status).toBe('conflict');

    engine.update((s) => ({ ...s, notes: 'mine 2' }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);

    engine.resolve({ ...engine.current(), version: 7 }, true);
    await vi.waitFor(() => expect(engine.getState().status).toBe('saved'));
    expect(save.mock.calls[1]![0]).toMatchObject({ notes: 'mine 2', version: 7 });
  });

  it('retries after a network error and keeps the draft dirty meanwhile', async () => {
    const save = vi
      .fn<(s: WorkoutSession) => Promise<WorkoutSession>>()
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'offline'))
      .mockImplementation(async (s) => ({ ...s, version: s.version + 1 }));
    const { engine } = setup(save);
    engine.update((s) => ({ ...s, notes: 'x' }));
    await engine.flush();
    expect(engine.getState().status).toBe('offline');
    expect(engine.isDirty()).toBe(true);

    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(engine.getState().status).toBe('saved');
  });

  it('marks the session ended when it was finished elsewhere', async () => {
    const { engine } = setup(async () => {
      throw new ApiError(409, 'INVALID_STATE', 'not in progress');
    });
    engine.update((s) => ({ ...s, notes: 'x' }));
    await engine.flush();
    expect(engine.getState().status).toBe('ended');
  });
});
