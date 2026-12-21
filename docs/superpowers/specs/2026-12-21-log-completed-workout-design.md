# Log an already-completed workout (today only) — design

**Size:** small change.

## Intent

Users log workouts in two ways: live, while training (handled well today), or _after_ training, by
adding exercises and typing in weights/reps at the end. The second case breaks today:

- `durationSec` is computed as `now − startedAt` (`workouts.service.ts` `complete`), so a 60-minute
  session logged in 10 minutes is saved as 10 minutes, and the clock times shown are wrong.
- Sets only count if each one is ticked `completed`; filled-in but unticked sets are dropped.

## Goals

- On the active workout screen, an **"Already done?"** button next to **Finish**.
- It opens a dialog with two time fields: **Started at** and **Finished at**.
- Saving: every set with values (reps > 0, or duration > 0 for timed exercises) on a non-skipped
  exercise is marked done; the workout is completed with the entered times, and the duration is
  `finished − started`.

## Non-goals / anti-goals

- **No backdating to other days.** Both times must be today (user's timezone). No date picker;
  missed days can't be logged or marked done later.
- No change to the live flow (Finish, timer, rest timer behave exactly as now).
- No separate "log past workout" screen.

## Approaches considered

1. **"Already done?" button + time dialog (chosen).** Smallest change, live flow untouched.
2. Finish always asks for duration (prefilled from timer). Rejected: adds a step to every live
   workout and still needs ticking each set.
3. Separate "Log a completed workout" screen. Rejected: a second logger to build and maintain.

Within option 1, a single "duration in minutes" field was considered first. Rejected: logging two
hours after training would shift the shown clock times. Explicit start/finish times fix that.

## Design

**Shared** — `workoutCompleteSchema` gains optional `startedAt` and `completedAt` (UTC ISO
datetimes), given together or not at all.

**API** — `POST /workouts/:id/complete` accepts `startedAt` + `completedAt`. When given, the server
checks (400 `VALIDATION_ERROR` otherwise):

- `startedAt < completedAt`;
- `completedAt ≤ now` (small clock-skew allowance, ~1 min);
- both fall on today's local date in the user's timezone (`localDateIn(timezone, …)` equals today).
  The session's `localDate` is set to today (covers a session opened on an earlier day and left open).

Then `startedAt`, `completedAt` are saved as given and `durationSec = completedAt − startedAt`.
When omitted, behaviour is unchanged (`completedAt = now`, elapsed duration). Idempotency unchanged:
an already completed workout is returned as-is. History, records and streaks key off `completedAt`
and `localDate`, which both stay "today", so nothing else changes.

**Web** (`ActiveWorkoutPage.tsx`)

- Outline "Already done?" button next to Finish.
- Dialog: two `type="time"` inputs.
  - Finished at: prefilled with the current time.
  - Started at: prefilled with the finish time minus 1 hour.
  - Client-side checks mirror the server's: start before finish, finish not in the future. Combined
    with today's date and converted to UTC ISO before sending.
- On save: update the session marking filled sets `completed: true` (client helper in
  `session.ts`), `flush()`, then call complete with both times; same error handling and navigation
  to the summary as Finish.
- The dialog says "N sets will be saved as done. Remove any you didn't do first." Routine workouts
  start with every planned set pre-filled, so this is how a planned set that wasn't done is caught.
  With no filled set, Save is disabled ("Enter reps or a time for at least one set first.").

**Docs** — API.md (complete body), openapi.json regenerated, ARCHITECTURE.md §7 note.

## Tests

- Shared schema: both-or-neither; ISO format.
- API integration: complete with times saves them and the derived duration; rejects start ≥ finish,
  finish in the future, and a time on another day; without times, unchanged; repeat complete is
  idempotent.
- Web unit: helper marks only filled sets of non-skipped exercises as done; dialog validation.

## Calls I made (check these)

- Started at defaults to one hour before Finished at.
- A workout can't cross midnight (both times must be today), per the today-only rule.
- Filled sets are auto-marked done only in this flow, not on normal Finish.

## Known limitations (accepted 2026-12-21)

- **Stale "new record" badges on other workouts.** A workout's `summary.newPrs` is computed once,
  when it is saved, against earlier workouts. Logging a workout whose finish time is earlier than
  another workout already completed today (same exercise) — or editing a past workout — recomputes
  the PR records correctly but does not recompute the badges stored on later workouts, so one can
  still show a record that is no longer one. Records, history, volume and the dashboard are correct.
  Fix (not planned yet): on save/edit, recompute `newPrs` for later workouts with the same exercises.
