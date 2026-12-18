import { describe, expect, it } from 'vitest';
import { computeRecords, newRecordsForSession, type HistoryEntry } from './records';

const lift = (sessionId: string, day: number, sets: [number, number][]): HistoryEntry => ({
  sessionId,
  completedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  trackingType: 'weight_reps',
  sets: sets.map(([weightKg, reps]) => ({ weightKg, reps })),
});

describe('computeRecords', () => {
  it('finds heaviest set, best volume and reps for weighted exercises', () => {
    const r = computeRecords([
      lift('A', 1, [
        [50, 12],
        [55, 10],
        [60, 8],
      ]),
      lift('B', 8, [
        [60, 10],
        [62.5, 5],
      ]),
    ]);
    expect(r.heaviestSet).toMatchObject({ weightKg: 62.5, reps: 5, sessionId: 'B' });
    expect(r.bestSessionVolume).toMatchObject({ volumeKg: 1630, sessionId: 'A' });
    expect(r.maxRepsInSet).toMatchObject({ reps: 12, sessionId: 'A' });
    expect(r.maxSessionReps).toMatchObject({ reps: 30, sessionId: 'A' });
    expect(r.repsAtWeight).toEqual([
      expect.objectContaining({ weightKg: 62.5, reps: 5 }),
      expect.objectContaining({ weightKg: 60, reps: 10, sessionId: 'B' }),
      expect.objectContaining({ weightKg: 55, reps: 10 }),
      expect.objectContaining({ weightKg: 50, reps: 12 }),
    ]);
    expect(r.lastAchievedAt).toBe('2026-12-08T10:00:00.000Z');
  });

  it('breaks heaviest-set ties by reps and keeps the earlier achievement on a full tie', () => {
    const r = computeRecords([
      lift('A', 1, [[100, 3]]),
      lift('B', 2, [[100, 5]]),
      lift('C', 3, [[100, 5]]),
    ]);
    expect(r.heaviestSet).toMatchObject({ weightKg: 100, reps: 5, sessionId: 'B' });
  });

  it('does not depend on input order', () => {
    const a = lift('A', 1, [[80, 5]]);
    const b = lift('B', 2, [[80, 5]]);
    expect(computeRecords([b, a]).heaviestSet?.sessionId).toBe('A');
  });

  it('tracks reps only for bodyweight and durations for timed exercises', () => {
    const bw = computeRecords([
      {
        sessionId: 'A',
        completedAt: 't1',
        trackingType: 'bodyweight_reps',
        sets: [{ reps: 10 }, { reps: 12, weightKg: 10 }],
      },
    ]);
    expect(bw).toMatchObject({ maxRepsInSet: { reps: 12 }, maxSessionReps: { reps: 22 } });
    expect(bw.heaviestSet).toBeUndefined();
    expect(bw.bestSessionVolume).toBeUndefined();

    const timed = computeRecords([
      {
        sessionId: 'A',
        completedAt: 't1',
        trackingType: 'duration',
        sets: [{ durationSec: 60 }, { durationSec: 45 }],
      },
      { sessionId: 'B', completedAt: 't2', trackingType: 'duration', sets: [{ durationSec: 90 }] },
    ]);
    expect(timed.longestSet).toMatchObject({ durationSec: 90, sessionId: 'B' });
    expect(timed.longestSessionDuration).toMatchObject({ durationSec: 105, sessionId: 'A' });
  });

  it('is empty without history', () => {
    expect(computeRecords([])).toEqual({});
  });
});

describe('newRecordsForSession', () => {
  const history = [
    lift('A', 1, [[60, 8]]),
    lift('B', 8, [
      [65, 5],
      [60, 8],
    ]),
    lift('C', 15, [[70, 3]]),
  ];

  it('reports records beaten at the time, with the previous best', () => {
    const prs = newRecordsForSession(history, 'B');
    expect(prs.map((p) => p.type).sort()).toEqual([
      'bestSessionVolume',
      'heaviestSet',
      'maxSessionReps',
    ]);
    expect(prs.find((p) => p.type === 'heaviestSet')).toEqual({
      type: 'heaviestSet',
      value: { weightKg: 65, reps: 5 },
      previous: { weightKg: 60, reps: 8 },
    });
  });

  it('ignores later sessions when judging an older one', () => {
    expect(newRecordsForSession(history, 'B').some((p) => p.type === 'heaviestSet')).toBe(true);
  });

  it('does not count a first-ever performance or ties', () => {
    expect(newRecordsForSession(history, 'A')).toEqual([]);
    expect(newRecordsForSession([lift('A', 1, [[60, 8]]), lift('B', 2, [[60, 8]])], 'B')).toEqual(
      [],
    );
  });
});
