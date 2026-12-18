# FitCircle AI — Product Requirements Document (MVP)

Status: **Draft for approval (Phase 0)** · Last updated: 2026-12-18

## 1. Product summary

FitCircle AI is a mobile-first, installable web app (PWA). It lets a small group of gym friends plan workouts, log them set by set, track records and body weight, and ask an AI coach questions that are answered from their own recorded data.

The first release is for about 5–10 people. The architecture should still let it grow into a commercial product without a rewrite.

### Product principles

1. **Logging comes first.** Logging a set during a workout must take as few taps as possible, and data must never be lost.
2. **Recorded facts are computed by code.** Volumes, records, weight change and consistency come from deterministic application code. The AI explains and advises. It never calculates or invents facts.
3. **Private by default.** Each user sees only their own data. Fitness data goes to the AI provider only after the user consents.
4. **Keep it simple.** One backend, one database, minimal infrastructure.

## 2. Users

| Persona                  | Needs                                                                         |
| ------------------------ | ----------------------------------------------------------------------------- |
| Regular lifter (primary) | Follow a weekly split, log sets quickly, see last session's numbers, beat PRs |
| Beginner                 | Guidance on exercises and progression, simple routines, encouragement         |
| Weight-goal user         | Log body weight, see trend against starting and target weight                 |

## 3. MVP scope (approved modules only)

| #   | Module                  | Summary                                                                             |
| --- | ----------------------- | ----------------------------------------------------------------------------------- |
| 1   | Authentication          | Cognito sign-up, email verification, login/logout, password reset, account deletion |
| 2   | Fitness profile & goals | Onboarding, editable profile, goal history, canonical units                         |
| 3   | Exercises & routines    | Seeded library, custom exercises, routines, weekly schedule                         |
| 4   | Workout tracking        | Live session logging with autosave, resume, complete, discard, edit, delete         |
| 5   | History & PRs           | Workout history, per-exercise history, automatic PRs, charts                        |
| 6   | Weight & progress       | Weight and measurement log, trends, charts, period filters                          |
| 7   | AI coach                | Personalized, streaming, consent-gated chatbot with stored conversations            |
| 8   | Dashboard               | Today's plan, weekly stats, weight, PRs, activity, quick actions                    |

### Explicitly out of scope

Payments and subscriptions, nutrition or meal tracking, social features (friends, followers, community, leaderboards, challenges), trainer or gym management, progress photos, wearables, posture analysis, food scanning, native mobile apps, and separate plan-generation modules. **Any additional functionality needs explicit approval.**

## 4. Functional requirements

### 4.1 Authentication (Module 1)

- Register with name, email and password (Cognito password policy: minimum 8 characters with upper, lower and number).
- Verify email with a 6-digit code and allow resending the code.
- Log in, log out, run the forgot-password flow and reset the password.
- Sessions are managed by Cognito tokens: access and ID tokens are short-lived and the refresh token renews them.
- Protected routes. Users with an incomplete profile are redirected to `/onboarding`.
- Account deletion removes all application data, then the Cognito user.
- No passwords are stored in DynamoDB. The backend derives identity only from verified access tokens.

**Acceptance:** a new user can register, verify, log in and reach onboarding. An unauthenticated user cannot reach protected pages or APIs. After deletion, no data remains for that user ID.

### 4.2 Fitness profile and goals (Module 2)

Onboarding collects: full name, age, gender (optional), height, current weight, target weight (optional), fitness goal, experience level, weekly workout frequency (1–7), dietary preference, unit system (metric or imperial) and timezone (auto-detected and editable).

- Goals: fat loss, muscle gain, weight maintenance, strength improvement, general fitness.
- Experience: beginner, intermediate, advanced.
- Diet: vegetarian, non-vegetarian, vegan, other (with optional free text).
- **Starting weight** is set at onboarding and never overwritten by later logs. **Current weight** is the most recent progress entry, falling back to the onboarding weight.
- Changing the goal type creates a new goal record and marks the previous one `superseded`, so goal history is kept.
- Canonical storage is kg, cm and seconds. Values are converted for display based on the unit system.
- **Age** is stored as `birthYear` (derived at entry) so it doesn't go stale. _(Decision D7)_

### 4.3 Exercises and routines (Module 3)

- The seeded library has about 80–100 common exercises across chest, back, shoulders, biceps, triceps, legs, core, cardio and full body.
- Exercise fields: ID, name, primary muscle group, secondary muscle groups, equipment, instructions, tracking type (`weight_reps`, `bodyweight_reps`, `duration`) and owner (`SYSTEM` or the user ID).
- Users can browse, search by name and filter by muscle group. They can create, edit and delete private custom exercises. Deleting a custom exercise archives it so history snapshots stay valid.
- Routines have a name, optional description and an ordered list of exercises. Each exercise has an ordered list of 1–20 planned sets, and each set has its own target reps (or duration) and optional weight, e.g. 12 × 50 kg, 10 × 60 kg, 8 × 65 kg. Rest seconds are set per exercise. Starting a workout pre-fills each set's target from the routine.
- Users can add, remove and reorder exercises, and edit, duplicate or archive routines.
- **Weekly schedule:** each routine can be assigned to one or more weekdays. Each weekday holds at most one routine. A weekday with no routine is a rest day. _(Decision D4)_
- Editing or archiving a routine never changes completed workouts, because sessions store snapshots.

### 4.4 Daily workout tracking (Module 4) — core feature

- Start today's scheduled routine, any other routine, or an empty session.
- **Only one in-progress session per user** at a time.
- Each exercise shows the previous performance (the last completed session's sets for that exercise).
- Users enter actual weight and reps (or duration) per set, mark sets complete, add or remove sets, add or skip exercises, and add workout notes.
- A duration timer runs from the session start.
- **Autosave** (debounced) to the server with optimistic versioning, plus a local draft in IndexedDB or localStorage as a safety net.
- Refreshing or reopening the app resumes the in-progress session.
- Users can complete the session (idempotent), discard it (with confirmation), view the summary, edit a completed session and delete a session.
- Statuses: `in_progress`, `completed`, `discarded`.
- **Volume** = Σ(weight × reps) over completed sets of `weight_reps` exercises only. Bodyweight reps and durations are reported as separate metrics and never mixed into weight volume.

**Example:** 50×12 + 55×10 + 60×8 = 600 + 550 + 480 = **1,630 kg**.

### 4.5 History and personal records (Module 5)

- Paginated workout history with a date-range filter, plus a detail view for each workout.
- Per-exercise history: a table of past sessions and charts of top-set weight, session volume and reps (or duration) over time.
- Comparison of the current workout to the previous one, shown in the session and in the summary.
- PRs are calculated automatically by application code:
  - **Heaviest set:** max weight over completed `weight_reps` sets. Ties are broken by higher reps.
  - **Best reps at weight:** the highest reps achieved at each distinct weight.
  - **Best session volume:** the highest per-exercise volume in one session.
  - **Bodyweight:** most reps in a set and most total reps in a session.
  - **Duration:** longest single set and longest total duration in a session.
- PRs are recalculated for affected exercises whenever a completed workout is edited or deleted.

### 4.6 Weight and progress (Module 6)

- One entry per calendar date (local) with required weight and optional chest, waist and arm measurements and notes. _(Decision D5)_
- Users can add, edit and delete entries. History is shown as charts and a list, filtered by 1W, 1M, 3M or all time.
- Shows starting weight, current weight, target weight and change (absolute and %).
- The UI wording describes "weight change" only and never claims fat loss or muscle gain.
- Validation: weight 20–400 kg and measurements 10–300 cm (in canonical units). Dates cannot be in the future.

### 4.7 AI fitness coach (Module 7)

- A chat interface with streamed responses and multiple stored conversations that can be listed, opened and deleted.
- Answers are personalized with backend-computed summaries of profile, goal, routines, recent workouts, exercise history, PRs, weight trend and consistency. The backend never sends the full history.
- **Consent gate:** before the first chat, the user chooses whether personal fitness data may be shared with the AI provider. If they decline, the coach still answers general questions without personal context. Consent can be changed in settings.
- Daily limit of 20 messages per user (configurable) and a cap on output tokens. Remaining quota is shown.
- If the AI is unavailable, the user sees a friendly error and all other features keep working.
- Responses separate "From your logs" (facts) from "Suggestions". The coach avoids medical diagnosis and recommends professionals when appropriate.

### 4.8 Dashboard (Module 8)

Definitions (all computed in the user's timezone; weeks run Monday–Sunday _(Decision D6)_):

| Widget                      | Definition                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Greeting and date           | Time-of-day greeting with the user's first name, and today's local date                                                      |
| Today's workout             | Routine scheduled for today's weekday, or "Rest day"                                                                         |
| Quick start                 | Starts today's routine, or an empty session                                                                                  |
| Resume                      | Shown when an in-progress session exists                                                                                     |
| Workouts this week          | Count of sessions with status `completed` whose `completedAt` falls in the current local week                                |
| Weekly target               | Profile `workoutFrequency`                                                                                                   |
| Consistency                 | min(100%, completed sessions in the last 4 full weeks ÷ (target × 4)). Shown as "—" until the account is at least 7 days old |
| Current weight and progress | Latest weight, change from starting weight, and distance to target                                                           |
| Recent PRs                  | 5 most recent PR events                                                                                                      |
| Recent activity             | 5 most recent completed workouts                                                                                             |
| Weekly activity chart       | Completed workouts and total training minutes per day for the current week                                                   |
| AI coach shortcut           | Link to `/coach`                                                                                                             |

New users see empty states, never placeholder numbers.

## 5. Non-functional requirements

- **Mobile-first:** usable one-handed on 360px-wide screens, with touch targets of at least 44px.
- **Performance:** dashboard API p95 under 500 ms at MVP scale. Autosave must not block the UI.
- **Reliability:** no loss of workout data on refresh, tab close or a brief network loss.
- **Accessibility:** WCAG 2.1 AA contrast, keyboard navigation and labelled controls.
- **Privacy:** minimum PII stored (name only; email stays in Cognito). Account deletion is complete.
- **Cost:** AWS spend of about $10–20/month at MVP scale (see DEPLOYMENT.md). OpenAI is billed separately.

## 6. MVP acceptance criteria

These are the criteria in spec §16, tracked in TASKS.md. The MVP is done when every criterion passes its automated tests and is checked by hand on mobile and desktop.

## 7. Decisions requiring approval

See [DEVELOPMENT_PLAN.md §5](DEVELOPMENT_PLAN.md#5-decisions-requiring-approval). Decision numbers (D1…) are referenced throughout the docs.
