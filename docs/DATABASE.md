# FitCircle AI — DynamoDB Data Model

Status: **Draft for approval (Phase 0)**

## 1. Conventions

- **Table names:** `${DYNAMODB_TABLE_PREFIX}-${Name}`, for example `fitcircle-dev-WorkoutSessions` and `fitcircle-prod-WorkoutSessions`. Dev and prod live in separate tables, and production uses its own AWS account or region if available.
- **Capacity:** on-demand (`PAY_PER_REQUEST`).
- **Encryption:** at rest by default (AWS-owned key). **PITR** and **deletion protection** are on in production.
- **IDs:** ULIDs (time-ordered). Exercise IDs carry a prefix: `sys_<slug>` for system exercises and `usr_<ulid>` for custom ones, so the owner can be derived from the ID.
- **Timestamps:** ISO-8601 UTC strings (`createdAt`, `updatedAt`, `startedAt`, `completedAt`). **Local dates** (`YYYY-MM-DD`) are computed in the user's timezone and stored next to the timestamps where calendar logic needs them.
- **Canonical units:** mass in kg (number, up to 3 decimals), length in cm, time in seconds. No unit is stored per value. Display conversion happens in the frontend.
- **User identity:** `userId` is the Cognito `sub`.
- **Authorization:** every private query uses the authenticated `userId` as the partition key, or verifies ownership first (AIMessages).
- **Item size:** size-bounded by validation (see §6). All items stay far below 400 KB.

## 2. Tables

| #   | Table                                | PK               | SK                                                | GSIs                                                             |
| --- | ------------------------------------ | ---------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Users                                | `userId`         | —                                                 | —                                                                |
| 2   | FitnessGoals                         | `userId`         | `goalId`                                          | —                                                                |
| 3   | Exercises                            | `ownerId`        | `exerciseId`                                      | —                                                                |
| 4   | WorkoutRoutines                      | `userId`         | `routineId`                                       | —                                                                |
| 5   | WorkoutSessions                      | `userId`         | `sessionId`                                       | **GSI1 `byCompletedAt`**: PK `userId`, SK `completedAt` (sparse) |
| 6   | PersonalRecords                      | `userId`         | `exerciseId`                                      | —                                                                |
| 7   | ProgressLogs                         | `userId`         | `date`                                            | —                                                                |
| 8   | AIConversations                      | `userId`         | `conversationId`                                  | —                                                                |
| 9   | AIMessages                           | `conversationId` | `messageId`                                       | —                                                                |
| 10  | **ExerciseHistory** _(proposed, D1)_ | `userId`         | `historyKey` = `exerciseId#completedAt#sessionId` | —                                                                |

### Why ExerciseHistory

The questions "all past performances of exercise X" (history page, previous performance, PR recompute, AI context) can't be answered efficiently from `WorkoutSessions`, because exercises are nested inside each session item. A small projection item per (session, exercise) written **in the same transaction** as completion supports `begins_with(historyKey, exerciseId#)` queries, sorted by time, with no scans and no GSI.

## 3. Item shapes

### 3.1 Users

```ts
{
  userId, name,
  birthYear, gender?,                       // gender: 'male'|'female'|'non_binary'|'prefer_not_to_say'
  heightCm,
  startingWeightKg, startingWeightDate,     // immutable after onboarding (editable only explicitly)
  currentWeightKg, currentWeightDate,       // denormalized latest ProgressLog (or onboarding weight)
  currentGoalId, currentGoalType, targetWeightKg?,  // mirrored from active goal
  experienceLevel, workoutFrequency,        // 1..7 per week
  dietaryPreference, dietaryPreferenceOther?,
  unitSystem: 'metric'|'imperial',
  timezone,                                 // IANA, e.g. 'Asia/Kolkata'
  onboardingCompletedAt?,
  activeSessionId?,                         // at most one in-progress workout
  aiConsent?: { granted: boolean, version: string, updatedAt },
  aiUsage?: { day: 'YYYY-MM-DD', messages: number, inputTokens: number, outputTokens: number },
  createdAt, updatedAt, version
}
```

Email is **not** stored. It is read from the Cognito ID token on the client when it needs to be displayed.

### 3.2 FitnessGoals

`{ userId, goalId, goalType, targetWeightKg?, status: 'active'|'superseded', startedAt, endedAt?, createdAt, updatedAt }`

### 3.3 Exercises

`{ ownerId: 'SYSTEM'|userId, exerciseId, name, nameLower, primaryMuscle, secondaryMuscles[], equipment, instructions, trackingType: 'weight_reps'|'bodyweight_reps'|'duration', archived?: boolean, createdAt, updatedAt }`

`primaryMuscle` is one of the categories: chest, back, shoulders, biceps, triceps, legs, core, cardio, full_body.

### 3.4 WorkoutRoutines

```ts
{ userId, routineId, name, description?, status: 'active'|'archived',
  scheduledDays: number[],            // ISO weekday 1=Mon..7=Sun; unique across the user's active routines
  exercises: [{ entryId, exerciseId, exerciseName, trackingType, primaryMuscle, order, restSec,
                sets: [{ reps?, weightKg?, durationSec? }] }],   // 1–20 planned sets, each with its own target
  createdAt, updatedAt, version }
```

### 3.5 WorkoutSessions

```ts
{ userId, sessionId, status: 'in_progress'|'completed'|'discarded',
  routine?: { routineId, name },                   // snapshot
  startedAt, completedAt?, discardedAt?, localDate, durationSec?,
  notes?,
  exercises: [{ entryId, exerciseId, order, skipped: boolean, notes?, restSec?,
                snapshot: { name, trackingType, primaryMuscle, equipment },
                sets: [{ setId, weightKg?, reps?, durationSec?, completed: boolean,
                         target?: { reps?, weightKg?, durationSec? } }] }],
  summary?: { totalVolumeKg, completedSets, totalReps, totalDurationSec, exercisesPerformed, newPrs: [...] },
  derivedState?: 'pending'|'ok',                     // 'pending' until PRs are recomputed; repaired on the next read
  version, createdAt, updatedAt }
```

`completedAt` exists only on completed sessions, which makes GSI1 sparse: it lists completed workouts only.

### 3.6 ExerciseHistory

```ts
{ userId, historyKey, exerciseId, sessionId, completedAt, localDate,
  exerciseName, trackingType,
  sets: [{ weightKg?, reps?, durationSec? }],           // completed sets only
  metrics: { topSetWeightKg?, topSetReps?, volumeKg?, totalReps?, maxReps?,
             maxDurationSec?, totalDurationSec? } }
```

### 3.7 PersonalRecords (one item per user and exercise)

```ts
{ userId, exerciseId, exerciseName, trackingType,
  heaviestSet?:        { weightKg, reps, sessionId, achievedAt },
  bestSessionVolume?:  { volumeKg, sessionId, achievedAt },
  maxRepsInSet?:       { reps, sessionId, achievedAt },
  maxSessionReps?:     { reps, sessionId, achievedAt },
  longestSet?:         { durationSec, sessionId, achievedAt },
  longestSessionDuration?: { durationSec, sessionId, achievedAt },
  repsAtWeight?: [{ weightKg, reps, sessionId, achievedAt }],   // capped at 50 distinct weights
  lastAchievedAt, updatedAt }
```

### 3.8 ProgressLogs

`{ userId, date: 'YYYY-MM-DD', weightKg, chestCm?, waistCm?, armCm?, notes?, createdAt, updatedAt }`

### 3.9 AIConversations

`{ userId, conversationId, title, titled?, summary?, summarizedThroughMessageId?, messageCount, lastMessageAt?, createdAt, updatedAt }`

`titled` is set once the title was given or taken from the first question (the first 60 characters).

### 3.10 AIMessages

`{ conversationId, messageId, userId, role: 'user'|'assistant', content, status: 'complete'|'partial'|'error', provider?, model?, promptVersion?, contextSections?: string[], usage?: { inputTokens, outputTokens }, createdAt }`

## 4. Access patterns

| #    | Access pattern                                          | Operation                                                                                                                                                                                             |
| ---- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AP1  | Get profile                                             | `GetItem Users(userId)`                                                                                                                                                                               |
| AP2  | Update profile (onboarding writes profile + first goal) | `TransactWrite [Update Users, Put FitnessGoals]`                                                                                                                                                      |
| AP3  | List goal history                                       | `Query FitnessGoals PK=userId` (desc)                                                                                                                                                                 |
| AP4  | Change goal                                             | `TransactWrite [Update old goal status=superseded (cond active), Put new goal, Update Users.currentGoal*]`                                                                                            |
| AP5  | List library (system + mine)                            | `Query Exercises PK=SYSTEM` + `Query PK=userId`; merge, search and filter in the service (library < 500 items; system list cached in memory)                                                          |
| AP6  | Get exercise by ID                                      | Owner derived from prefix → `GetItem`. A `usr_` ID requires `ownerId = auth userId`                                                                                                                   |
| AP7  | Create, update or archive custom exercise               | `Put` / `Update` with `ownerId = userId` (condition `attribute_exists`)                                                                                                                               |
| AP8  | List routines (active / archived)                       | `Query WorkoutRoutines PK=userId`, filter by status (small set)                                                                                                                                       |
| AP9  | Get, update or archive routine                          | `GetItem` / `Update` (cond `version`)                                                                                                                                                                 |
| AP10 | Assign weekdays (unique per day)                        | Read the user's routines (AP8) → `TransactWrite` updating each affected routine                                                                                                                       |
| AP11 | Start workout                                           | `TransactWrite [Put session (cond not exists), Update Users SET activeSessionId (cond attribute_not_exists(activeSessionId))]`                                                                        |
| AP12 | Get active workout                                      | `GetItem Users` → `GetItem WorkoutSessions(userId, activeSessionId)`                                                                                                                                  |
| AP13 | Previous performance for exercises in a session         | Per exercise: `Query ExerciseHistory PK=userId, begins_with(SK, exerciseId#)`, `ScanIndexForward=false, Limit=1` (parallel, ≤ 30)                                                                     |
| AP14 | Autosave session                                        | `UpdateItem` with condition `version = :v AND status = in_progress`                                                                                                                                   |
| AP15 | Complete workout                                        | `TransactWrite [Update session, Put ExerciseHistory × n, Update Users REMOVE activeSessionId]`, then AP19                                                                                             |
| AP16 | Discard workout                                         | `TransactWrite [Update session status=discarded (cond in_progress), Update Users REMOVE activeSessionId]`                                                                                             |
| AP17 | Workout history by date range                           | `Query GSI1 PK=userId, SK BETWEEN fromUtc AND toUtc`, desc, paginated                                                                                                                                 |
| AP18 | Exercise history                                        | `Query ExerciseHistory PK=userId, SK begins_with exerciseId#` (optionally `BETWEEN exerciseId#from AND exerciseId#to`), paginated                                                                     |
| AP19 | Recompute PRs for an exercise                           | AP18 (all items for the exercise) → compute → `PutItem PersonalRecords`                                                                                                                               |
| AP20 | Edit or delete a completed workout                      | `TransactWrite [Update/Delete session, Delete old + Put new ExerciseHistory]`, then AP19 for the union of exercises                                                                                   |
| AP21 | List PRs                                                | `Query PersonalRecords PK=userId` (one item per exercise trained)                                                                                                                                     |
| AP22 | Recent PR events (dashboard)                            | AP21 → sort by `lastAchievedAt` in memory (bounded by the number of exercises)                                                                                                                        |
| AP23 | Progress entries by period                              | `Query ProgressLogs PK=userId, SK BETWEEN from AND to`                                                                                                                                                |
| AP24 | Add, edit or delete a progress entry                    | `TransactWrite [Put/Update/Delete log, Update Users currentWeight*]`. On delete, the latest entry is found with `Query Limit=1 desc`                                                                  |
| AP25 | Dashboard                                               | AP1 + AP8 + AP12 + AP17 (last 4 weeks) + AP22 + AP23 (latest)                                                                                                                                         |
| AP26 | List conversations                                      | `Query AIConversations PK=userId` desc (ULID order), paginated                                                                                                                                        |
| AP27 | Messages of a conversation                              | `GetItem AIConversations(userId, conversationId)` (ownership) → `Query AIMessages PK=conversationId`, paginated                                                                                       |
| AP28 | Append a message                                        | Ownership check → `Put AIMessages` → `Update AIConversations` (messageCount, lastMessageAt)                                                                                                           |
| AP29 | Daily AI quota                                          | `UpdateItem Users` with condition `aiUsage.day <> :today OR aiUsage.messages < :limit`, then increment (or reset on a new day)                                                                        |
| AP30 | Delete conversation                                     | Ownership check → delete the conversation item → query and `BatchWrite` delete messages                                                                                                               |
| AP31 | Delete account                                          | Query every user-partitioned table by `userId` and batch delete; per conversation, delete messages; delete the Users item last; then Cognito `DeleteUser` (authorised by the user's own access token) |

There are **no scans** in any request path. The only scan is in the seed and maintenance scripts.

## 5. Consistency rules

- **One active session:** enforced by `Users.activeSessionId` and a conditional transaction (AP11).
- **Stale autosave:** `version` condition (AP14). The client gets `409 VERSION_CONFLICT`.
- **Idempotent completion:** status condition in the transaction plus deterministic PR recompute (see ARCHITECTURE §5.2).
- **Derived data:** `ExerciseHistory` is written only by completion, edit and delete transactions. PRs are always recomputed from history and never incremented, so retries are safe.
- **Starting weight vs current weight:** progress writes update `current*` only when the entry date ≥ `currentWeightDate`.
- **Pagination:** opaque base64url cursors wrap `LastEvaluatedKey`. When decoded, the server **rejects** any cursor whose partition key does not match the authenticated user (or the owned conversation).

## 6. Size limits (enforced by Zod)

| Field                               | Limit                                                          |
| ----------------------------------- | -------------------------------------------------------------- |
| Exercises per session or routine    | 30                                                             |
| Sets per exercise                   | 20                                                             |
| Notes (workout, exercise, progress) | 1,000 chars                                                    |
| Names                               | 100 chars; instructions 2,000 chars                            |
| AI message (user)                   | 2,000 chars; assistant output capped by `AI_MAX_OUTPUT_TOKENS` |
| `repsAtWeight`                      | 50 entries                                                     |

The worst-case session item is about 30 × 20 sets × ~120 B ≈ 72 KB plus snapshots, comfortably under 400 KB.

## 7. Scripts

- `pnpm db:init`: creates tables and GSIs from `apps/api/src/database/tables.ts`. It only works against `DYNAMODB_ENDPOINT` (local) unless run with `--allow-aws --env dev` (needs approval for any AWS run).
- `pnpm db:seed`: upserts system exercises from `seed/exercises.json` (idempotent, keyed by `sys_<slug>`).
- `pnpm db:reset`: local only, refuses to run without `DYNAMODB_ENDPOINT`.
- Production tables are created by the CloudFormation template `infrastructure/dynamodb.yml`. A CI check compares its key schemas with `tables.ts`.
