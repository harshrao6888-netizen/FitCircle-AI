# FitCircle AI — REST API

Status: auth, profile, goals, account, exercises, routines, workouts, history, records, progress the AI coach and the dashboard are implemented (Phases 1–7). The machine-readable OpenAPI 3.1 spec for implemented routes is generated from the shared Zod schemas: it is committed as [`docs/openapi.json`](openapi.json) (`pnpm --filter @fitcircle/api openapi`) and served at `GET /api/v1/docs/openapi.json` outside production. A test fails if a mounted route is missing from it.

## 1. Conventions

- **Base URL:** `/api/v1`
- **Auth:** `Authorization: Bearer <Cognito access token>` on every endpoint except `/health`. The user ID always comes from the token and never from the body, query or path.
- **Content type:** `application/json`. The AI message endpoint responds with `text/event-stream`.
- **Units:** request and response bodies use canonical units (kg, cm, seconds). The client converts for display.
- **Dates:** timestamps are ISO-8601 UTC. Calendar dates are `YYYY-MM-DD` in the user's timezone.

### 1.1 Response envelope

```json
// success
{ "data": { ... }, "meta": { "nextCursor": "eyJ..." } }

// error
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request",
             "details": [{ "path": "sets.0.reps", "message": "Expected number" }],
             "requestId": "b6c1…" } }
```

### 1.2 Status codes and error codes

| HTTP            | Code(s)                                                                  | When                                                  |
| --------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| 200 / 201 / 204 | —                                                                        | OK / created / deleted                                |
| 400             | `VALIDATION_ERROR`                                                       | Zod validation failed                                 |
| 401             | `UNAUTHENTICATED`                                                        | Missing, invalid or expired token                     |
| 403             | `FORBIDDEN`, `CONSENT_REQUIRED`                                          | Not allowed (for example editing a system exercise)   |
| 404             | `NOT_FOUND`                                                              | Missing **or not owned**. Ownership is never revealed |
| 409             | `CONFLICT`, `VERSION_CONFLICT`, `ACTIVE_WORKOUT_EXISTS`, `INVALID_STATE` | State conflicts                                       |
| 429             | `RATE_LIMITED`, `AI_QUOTA_EXCEEDED`                                      | Limits exceeded (`Retry-After` header)                |
| 503             | `AI_UNAVAILABLE`                                                         | AI provider down or not configured                    |
| 500             | `INTERNAL`                                                               | Unexpected error (no stack trace in production)       |

### 1.3 Pagination

Cursor-based: `?limit=20&cursor=<opaque>`. The default limit is 20 and the maximum is 100. The response includes `meta.nextCursor` (absent on the last page).

## 2. Endpoints

### Health

| Method | Path      | Notes                                                                                                                                    |
| ------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health` | `{ status: 'ok', version, uptime }`, unauthenticated. Doesn't check DynamoDB, to keep it cheap. `?deep=1` (internal only) pings DynamoDB |

### Profile and goals

| Method | Path         | Body / query                                                                                                                                                                                                                                     | Response                                                                                                           |
| ------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| GET    | `/profile`   | —                                                                                                                                                                                                                                                | Profile (Users item minus internal fields). `404 NOT_FOUND` if not onboarded yet; the client then shows onboarding |
| PATCH  | `/profile`   | Partial profile. **First call (onboarding)** must include all required fields plus `goalType` and optional `targetWeightKg`, and creates the profile and first goal atomically. Also used for `aiConsent: { granted }`, `unitSystem`, `timezone` | Profile (**201** when onboarding creates it, otherwise 200)                                                        |
| GET    | `/goals`     | —                                                                                                                                                                                                                                                | Goal history (newest first)                                                                                        |
| POST   | `/goals`     | `{ goalType, targetWeightKg? }`                                                                                                                                                                                                                  | New active goal (the previous one is superseded)                                                                   |
| PATCH  | `/goals/:id` | `{ targetWeightKg? }` (active goal only)                                                                                                                                                                                                         | Goal                                                                                                               |

### Exercises

| Method | Path                     | Body / query                                                                          | Notes                                                                                                                                            |
| ------ | ------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/exercises`             | `?q=&muscle=&owner=system\|mine\|all`                                                 | System and own custom exercises (not archived)                                                                                                   |
| POST   | `/exercises`             | `{ name, primaryMuscle, secondaryMuscles[], equipment, instructions?, trackingType }` | Creates a `usr_` exercise                                                                                                                        |
| GET    | `/exercises/:id`         | —                                                                                     | System or own exercise                                                                                                                           |
| PATCH  | `/exercises/:id`         | Partial                                                                               | Own only. `trackingType` is immutable once the exercise appears in history                                                                       |
| DELETE | `/exercises/:id`         | —                                                                                     | Own only. Archives it (history keeps its snapshot)                                                                                               |
| GET    | `/exercises/:id/history` | `?from=&to=&limit=&cursor=`                                                           | `{ entries, record }`: history newest first plus the PR item (`null` if none); `meta.nextCursor`. 404 unless the exercise is visible to the user |

### Routines

| Method | Path                      | Body                                                   | Notes                                                                                                                                                                                                      |
| ------ | ------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/routines`               | `?status=active\|archived`                             | Includes `scheduledDays`                                                                                                                                                                                   |
| POST   | `/routines`               | `{ name, description?, scheduledDays[], exercises[] }` | Assigning a day removes it from any other routine. Each exercise is `{ entryId?, exerciseId, restSec, sets: [{ reps?, weightKg?, durationSec? }] }` (1–20 sets; reps for rep-based, durationSec for timed) |
| GET    | `/routines/:id`           | —                                                      |                                                                                                                                                                                                            |
| PATCH  | `/routines/:id`           | Partial plus `expectedVersion`                         | Same day-uniqueness rule                                                                                                                                                                                   |
| DELETE | `/routines/:id`           | —                                                      | **Archives** it and clears its days. History is unaffected                                                                                                                                                 |
| POST   | `/routines/:id/duplicate` | `{ name? }`                                            | Copy with no scheduled days                                                                                                                                                                                |

### Workouts

| Method | Path                     | Body / query                                     | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------ | ------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/workouts`              | `{ routineId? }`                                 | `201 { session, previousPerformance }`. Routine sets are pre-filled with their targets. `409 ACTIVE_WORKOUT_EXISTS` with `details: [{ path: 'activeSessionId', message: <id> }]`                                                                                                                                                                                                                                                                                                                                              |
| GET    | `/workouts`              | `?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=&cursor=`  | Completed workouts, newest first: `{ sessionId, routine?, startedAt, completedAt, localDate, durationSec, summary, exerciseNames }`; dates are the user's local days; `meta.nextCursor`                                                                                                                                                                                                                                                                                                                                       |
| GET    | `/workouts/active`       | —                                                | Active session plus `previousPerformance`, or `data: null`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET    | `/workouts/:id`          | —                                                | Full session                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| PATCH  | `/workouts/:id`          | `{ expectedVersion, exercises, notes? }`         | Full replacement. Autosave (in progress) or edit (completed; history replaced, PRs recomputed for old and new exercises). Each exercise is `{ entryId, exerciseId, skipped, notes?, restSec?, sets: [{ setId, weightKg?, reps?, durationSec?, completed, target? }] }`; IDs are client ULIDs, the exercise snapshot is set by the server. `409 VERSION_CONFLICT`                                                                                                                                                              |
| POST   | `/workouts/:id/complete` | `{ expectedVersion?, startedAt?, completedAt? }` | **Idempotent.** Returns the completed session with `summary` including `newPrs`: records beaten compared with **earlier** workouts (a first-ever performance or a tie is not a record). `409 INVALID_STATE` if no set is done. `startedAt` + `completedAt` (both or neither, ISO) log a workout done earlier today: both must be today in the user's timezone, start before finish, finish not in the future (`400 VALIDATION_ERROR`); duration = finish − start and the workout counts for today. Without them, finish = now |
| POST   | `/workouts/:id/discard`  | —                                                | In progress only; repeating it is a no-op (`204`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| DELETE | `/workouts/:id`          | —                                                | Completed or discarded (`409` while in progress). Removes its history and recomputes PRs                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### Records

| Method | Path       | Notes                                                                                                              |
| ------ | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| GET    | `/records` | `?exerciseId=` optional. `{ records, recent }`: PR items sorted by exercise name, plus the latest 10 record events |

### Progress

| Method | Path              | Body / query                                             | Notes                                                                                                                    |
| ------ | ----------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/progress`       | `{ date, weightKg, chestCm?, waistCm?, armCm?, notes? }` | `409 CONFLICT` if the date already exists (use PATCH)                                                                    |
| GET    | `/progress`       | `?range=1w\|1m\|3m\|all` (default `3m`) or `?from=&to=`  | `{ entries, stats, from?, to }`; stats: starting, current, target, change, change %, to target, change within the period |
| PATCH  | `/progress/:date` | Partial                                                  |                                                                                                                          |
| DELETE | `/progress/:date` | —                                                        |                                                                                                                          |

### AI assistant

| Method | Path                             | Body              | Notes                                                                     |
| ------ | -------------------------------- | ----------------- | ------------------------------------------------------------------------- |
| POST   | `/ai/conversations`              | `{ title? }`      | Creates an empty conversation                                             |
| GET    | `/ai/conversations`              | `?limit=&cursor=` | Newest first. `meta` also has `{ available, dailyLimit, remainingToday }` |
| GET    | `/ai/conversations/:id/messages` | `?limit=&cursor=` | Newest first. Ownership verified (404 if not owned)                       |
| POST   | `/ai/conversations/:id/messages` | `{ content }`     | **SSE stream** (see below). Counts against the daily quota                |
| DELETE | `/ai/conversations/:id`          | —                 | Deletes the conversation and all its messages                             |

**SSE events** (`Content-Type: text/event-stream`):

```
event: meta    data: {"userMessageId":"…","assistantMessageId":"…","personalized":true}
event: delta   data: {"text":"Your bench press…"}
event: done    data: {"usage":{"inputTokens":2911,"outputTokens":412},"remainingToday":17}
event: error   data: {"code":"AI_UNAVAILABLE","message":"The coach is unavailable right now.","partial":true}
: ping         (comment heartbeat every 15 s)
```

Checks that fail before the stream opens are normal JSON errors: `404` (conversation not found or not owned), `429 AI_QUOTA_EXCEEDED` (daily limit), `429 RATE_LIMITED` (5 messages per minute), `503 AI_UNAVAILABLE` (no provider configured). The `error` event `code` is `AI_UNAVAILABLE`, `RATE_LIMITED` (provider busy) or `INTERNAL`. `partial: true` means part of the reply was produced and saved with `status: 'partial'`. If no text was produced, the message is refunded to the daily quota.

Errors found before the stream starts (validation, quota, ownership) return normal JSON errors with the matching HTTP status.

### Dashboard and account

| Method | Path         | Notes                                                                                                                                                                                                                                                                                                                                                                          |
| ------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/dashboard` | `{ greetingName, today, weekday, todayRoutine?, restDay, activeSession?, week: { start, completed, target, days[{ date, workouts, minutes }] }, consistency: { from, to, completed, target, pct \| null }, weight (as progress stats), recentPrs[5], recentWorkouts[5] }`. Workouts count on the local day they were completed. Type: `packages/shared/src/types/dashboard.ts` |
| DELETE | `/account`   | `{ confirm: "DELETE" }`. Deletes all data and the Cognito user. `204`. The client then signs out                                                                                                                                                                                                                                                                               |
