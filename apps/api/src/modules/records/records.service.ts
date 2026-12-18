import {
  computeRecords,
  newRecordsForSession,
  RECORD_TYPES,
  type ExerciseHistory,
  type PersonalRecord,
  type RecordEvent,
  type RecordsList,
  type SessionRecord,
  type WorkoutSession,
} from '@fitcircle/shared';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { AppError } from '../../utils/errors';
import { utcBounds } from '../../utils/time';
import type { ExercisesService } from '../exercises/exercises.service';
import type { HistoryItem } from '../workouts/workouts.types';
import type { RecordItem, RecordsRepository } from './records.repository';

const toRecord = ({ userId: _u, ...r }: RecordItem): PersonalRecord => r;
const RECENT_LIMIT = 10;

export class RecordsService {
  constructor(
    private readonly repo: RecordsRepository,
    private readonly exercises: ExercisesService,
    private readonly timezoneOf: (userId: string) => Promise<string>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /**
   * Recompute PR items from ExerciseHistory for the given exercises (deterministic, so safe to
   * retry). Returns each exercise's history for further use (e.g. session records).
   */
  async recompute(userId: string, exerciseIds: string[]): Promise<Map<string, HistoryItem[]>> {
    const unique = [...new Set(exerciseIds)];
    const histories = await Promise.all(unique.map((id) => this.repo.allHistory(userId, id)));
    const out = new Map<string, HistoryItem[]>();
    await Promise.all(
      unique.map(async (exerciseId, i) => {
        const history = histories[i]!;
        out.set(exerciseId, history);
        if (!history.length) return this.repo.delete(userId, exerciseId);
        const latest = history.reduce((a, b) => (b.completedAt > a.completedAt ? b : a));
        return this.repo.put(userId, {
          userId,
          exerciseId,
          exerciseName: latest.exerciseName,
          trackingType: latest.trackingType,
          ...computeRecords(history),
          updatedAt: this.clock().toISOString(),
        });
      }),
    );
    return out;
  }

  /** Records a session set at the time it was completed. */
  sessionRecords(session: WorkoutSession, histories: Map<string, HistoryItem[]>): SessionRecord[] {
    const out: SessionRecord[] = [];
    for (const [exerciseId, history] of histories) {
      const self = history.find((h) => h.sessionId === session.sessionId);
      if (!self) continue;
      for (const r of newRecordsForSession(history, session.sessionId)) {
        out.push({
          ...r,
          exerciseId,
          exerciseName: self.exerciseName,
          trackingType: self.trackingType,
        });
      }
    }
    return out;
  }

  async list(userId: string, exerciseId?: string): Promise<RecordsList> {
    const all = (await this.repo.list(userId)).map(toRecord);
    const records = exerciseId ? all.filter((r) => r.exerciseId === exerciseId) : all;
    const recent: RecordEvent[] = records
      .flatMap((r) =>
        RECORD_TYPES.flatMap((type) => {
          const v = r[type];
          if (!v) return [];
          const { sessionId, achievedAt, ...value } = v;
          return [
            {
              exerciseId: r.exerciseId,
              exerciseName: r.exerciseName,
              trackingType: r.trackingType,
              type,
              value,
              sessionId,
              achievedAt,
            },
          ];
        }),
      )
      .sort((a, b) => b.achievedAt.localeCompare(a.achievedAt))
      .slice(0, RECENT_LIMIT);
    records.sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
    return { records, recent };
  }

  /** Past performances of an exercise, newest first, plus its PR item. */
  async exerciseHistory(
    userId: string,
    exerciseId: string,
    q: { from?: string; to?: string; limit: number; cursor?: string },
  ): Promise<{ data: ExerciseHistory; nextCursor?: string }> {
    await this.exercises.getItem(userId, exerciseId); // 404 unless visible to this user
    const startKey = decodeCursor(q.cursor, { name: 'userId', value: userId }, [
      'userId',
      'historyKey',
    ]);
    if (startKey && !String(startKey.historyKey).startsWith(`${exerciseId}#`))
      throw new AppError('VALIDATION_ERROR', 400, 'Invalid cursor');
    const timezone = await this.timezoneOf(userId);
    const [page, record] = await Promise.all([
      this.repo.historyPage(
        userId,
        exerciseId,
        utcBounds(timezone, q.from, q.to),
        q.limit,
        startKey,
      ),
      this.repo.get(userId, exerciseId),
    ]);
    return {
      data: {
        entries: page.items.map((h) => ({
          sessionId: h.sessionId,
          completedAt: h.completedAt,
          localDate: h.localDate,
          exerciseName: h.exerciseName,
          trackingType: h.trackingType,
          sets: h.sets,
          metrics: h.metrics,
        })),
        record: record ? toRecord(record) : null,
      },
      nextCursor: encodeCursor(page.lastKey),
    };
  }
}
