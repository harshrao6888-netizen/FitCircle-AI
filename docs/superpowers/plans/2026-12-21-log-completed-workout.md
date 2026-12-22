# Log an Already-Completed Workout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user who logs sets after training mark the workout as already done with explicit "Started at" / "Finished at" times (today only).

**Architecture:** `POST /workouts/:id/complete` gains optional `startedAt` + `completedAt`; the service validates them against "today" in the user's timezone and derives `durationSec`. The web active-workout screen gets an "Already done?" button opening a dialog with two time inputs; on save it marks filled sets done, flushes, then completes with those times.

**Tech Stack:** Zod (shared), Express + DynamoDB (api, vitest + supertest integration), React + Vitest/RTL (web).

**Spec:** `docs/superpowers/specs/2026-12-21-log-completed-workout-design.md`

## Global Constraints

- Both times must be on **today's local date in the user's profile timezone**; `startedAt < completedAt`; `completedAt ≤ now + 60 s` (clock skew).
- Without the times, `complete` behaves exactly as today (`completedAt = now`, elapsed duration).
- Completing an already-completed workout stays idempotent (times ignored).
- Auto-marking filled sets as done happens only in the "Already done?" flow.
- Validation failures → `400 VALIDATION_ERROR` with `details[{ path, message }]`.
- Copy: button "Already done?"; dialog title "Log completed workout"; labels "Started at", "Finished at"; save button "Save".

## Review Focus

- A session started on an earlier day (left open) and logged today → must be completable with today's times; its `localDate` becomes today (else it could never be closed via this flow). Test in Task 2.
- Only one of `startedAt`/`completedAt` sent → 400, not silently ignored. Test in Task 1.
- Times entered in the dialog that are equal (start = finish) → blocked in the UI and 400 on the server. Tests in Tasks 2, 3.
- Sets on a skipped exercise with values → not marked done. Test in Task 3.
- Integration tests near local midnight (Asia/Kolkata) → tests derive times clamped to after local midnight so they don't flake. Task 2.

---

### Task 1: Shared schema

**Files:**

- Modify: `packages/shared/src/schemas/workouts.ts:58-61`
- Test: `packages/shared/src/schemas/workouts.test.ts` (create)

**Interfaces:**

- Produces: `workoutCompleteSchema` = `{ expectedVersion?: number; startedAt?: string (ISO datetime w/ offset); completedAt?: string }`, `.strict()`, refine: both or neither (error path `startedAt`). `WorkoutCompleteInput` updated.

- [ ] **Step 1: Write failing tests** — `accepts both times`, `accepts neither`, `rejects only one` (`safeParse({ completedAt }).success === false`), `rejects non-ISO` (`'17:30'`).
- [ ] **Step 2: Run** `pnpm --filter @fitcircle/shared test workouts` → FAIL.
- [ ] **Step 3: Implement** with `z.iso.datetime({ offset: true })` and `.refine((v) => (v.startedAt === undefined) === (v.completedAt === undefined), { path: ['startedAt'], message: 'Give both start and finish times, or neither' })`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(shared): optional start/finish times on workout complete`

### Task 2: API — complete with given times

**Files:**

- Modify: `apps/api/src/modules/workouts/workouts.controller.ts:40-44`, `apps/api/src/modules/workouts/workouts.service.ts:399-447`
- Test: `apps/api/src/modules/workouts/__tests__/workouts.int.test.ts`
- Docs: `docs/API.md:92`, `docs/ARCHITECTURE.md` §7 (one ADR line), regenerate `docs/openapi.json`

**Interfaces:**

- Consumes: Task 1 schema.
- Produces: `WorkoutsService.complete(userId, sessionId, expectedVersion?: number, times?: { startedAt: string; completedAt: string }): Promise<WorkoutSession>`.

- [ ] **Step 1: Write failing integration tests** (helper `todayTimes(minsAgoStart, minsAgoEnd)` returns ISO times clamped to ≥ local midnight Asia/Kolkata + 1 s):
  - `completes with given start and finish times` → `startedAt`/`completedAt` equal sent values, `durationSec === (end-start)/1000`, `localDate` = today (Asia/Kolkata).
  - `rejects start not before finish` → 400 `VALIDATION_ERROR`.
  - `rejects a finish time in the future` (now + 10 min) → 400.
  - `rejects a time on another day` (start = yesterday same time) → 400.
  - `retry with times on a completed workout returns it unchanged` → same `completedAt`.
- [ ] **Step 2: Run** `pnpm --filter @fitcircle/api test workouts` → new tests FAIL.
- [ ] **Step 3: Implement** — controller passes `{ startedAt, completedAt }` when present. In `complete`, after the state/version checks and before building `next`: if `times`, load `getUserState(userId)` timezone (default `'UTC'`), `today = localDateIn(tz, now)`; collect errors (`startedAt`: must be before finish; `completedAt`: not in the future (> now + 60 000 ms); each: `localDateIn(tz, t) !== today` → "Must be today"); throw `AppError('VALIDATION_ERROR', 400, 'Invalid workout times', errors)`. Then `startedAt = times.startedAt`, `completedAt = times.completedAt`, `localDate = today`, `durationSec = (end − start)/1000` clamped to `RANGES.durationSec`. `updatedAt` stays `now`.
- [ ] **Step 4: Run** api tests → PASS; then `pnpm --filter @fitcircle/api openapi`.
- [ ] **Step 5: Update docs** — API.md row: body `{ expectedVersion?, startedAt?, completedAt? }` + rules; ARCHITECTURE §7: "Workouts logged after training: complete accepts explicit start/finish (today only, user TZ); no backdating to other days."
- [ ] **Step 6: Commit** `feat(api): complete a workout with explicit start/finish times`

### Task 3: Web — "Already done?" flow

**Files:**

- Modify: `apps/web/src/features/workout/session.ts` (helper), `apps/web/src/features/workout/api.ts:38-48`, `apps/web/src/features/workout/ActiveWorkoutPage.tsx`
- Create: `apps/web/src/features/workout/components/LogCompletedDialog.tsx`
- Test: `apps/web/src/features/workout/session.test.ts`, `apps/web/src/features/workout/components/LogCompletedDialog.test.tsx` (create)

**Interfaces:**

- Consumes: Task 2 endpoint body.
- Produces:
  - `markFilledSetsDone(s: WorkoutSession): WorkoutSession` — non-skipped exercises: set `completed: true` where reps > 0 (rep-based) or durationSec > 0 (timed); others untouched.
  - `useCompleteWorkout` mutation var gains `times?: { startedAt: string; completedAt: string }`, sent in the body.
  - `LogCompletedDialog({ open, onOpenChange, pending, onSave(times) })`; pure helper exported from the same file: `timesFromInputs(start: 'HH:mm', end: 'HH:mm', now: Date): { startedAt, completedAt } | { error: string }` (today's local date; errors "Start must be before finish", "Finish can't be in the future").

- [ ] **Step 1: Failing tests**
  - session.test: `markFilledSetsDone marks filled sets, leaves empty and skipped ones`.
  - LogCompletedDialog.test: `timesFromInputs` happy path (ISO for today), start = finish → error, finish after now → error; render test: defaults Finished = now's HH:mm, Started = 1 h earlier (clamped to 00:00), duration text "1 h 0 min", Save calls `onSave` with ISO times; Save disabled when invalid with the error shown.
- [ ] **Step 2: Run** `pnpm --filter web test workout` → FAIL.
- [ ] **Step 3: Implement** helper, hook param, dialog (shadcn `Dialog`, `Input type="time"`, `Label`, `Button`), and in `ActiveWorkoutPage` an outline "Already done?" button beside Finish. Handler `logCompleted(times)`: `sync.update(markFilledSetsDone)` (use whatever update signature `useWorkoutSync` exposes), `await sync.flush()`, same dirty check, error toasts and summary navigation as `finish()`, passing `times`.
- [ ] **Step 4: Run** web tests → PASS.
- [ ] **Step 5: Commit** `feat(web): log an already-completed workout with start/finish times`

### Task 4: Full verification

- [ ] `pnpm lint && pnpm typecheck && pnpm test` → all green.
- [ ] Update `TASKS.md` with a line for this feature. Commit.
