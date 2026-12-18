# FitCircle AI — Task Tracker

Legend: ✅ done · 🔄 in progress · ⏳ pending · ⛔ blocked

_Last updated: 2026-12-18_

## Phase 0 — Planning and documentation ✅

- ✅ Inspect repository (empty, new project)
- ✅ docs/PRD.md, ARCHITECTURE.md, DATABASE.md, API.md, DEVELOPMENT_PLAN.md, SECURITY.md, AI_INTEGRATION.md, DEPLOYMENT.md
- ✅ TASKS.md, CLAUDE.md, README.md
- ✅ Plan approved with recommended defaults (D8: user has a domain; D14: OpenAI, user has a key)

## Phase 1 — Foundation ✅

- ✅ Git repo (`main`) and pnpm workspace (`apps/web`, `apps/api`, `packages/shared`)
- ✅ TypeScript (pinned ~6.0 for typescript-eslint compatibility), ESLint, Prettier, Vitest
- ✅ packages/shared: enums, API types, error codes, limits, common Zod schemas, unit conversion, volume calc (+ tests)
- ✅ apps/api: env validation (fail-fast), pino logging with redaction, request IDs, Helmet, CORS allowlist, rate limiting, error handler, validate middleware, `/health` (+ loopback-only deep check)
- ✅ apps/web: Vite, Tailwind v4, shadcn/ui base components, React Router, TanStack Query, Zustand theme store (light/dark/system), AppShell (bottom nav + desktop sidebar), placeholder pages
- ✅ docker-compose with DynamoDB Local (+ optional admin UI); `db:init` / `db:seed` / `db:reset` with AWS/production guards
- ✅ `.env.example` files, `.gitignore`, `.dockerignore`
- ✅ CI workflow (format, lint, typecheck, unit + integration tests, build, audit)
- ✅ API Dockerfile (multi-stage, non-root, healthcheck) — built and smoke-tested locally
- ⏳ OpenAPI generation — deferred to Phase 2, when the first real endpoints and schemas exist
- ✅ Exercise seed catalogue — delivered in Phase 3

Verified 2026-12-18: 35 unit tests + 3 integration tests pass; lint, typecheck, build and `pnpm audit --prod` clean.

## Phase 2 — Authentication and profile ✅

- ✅ Cognito template `infrastructure/cognito.yml` (email sign-in, verification, password policy, public SRP client, prevent user-existence errors)
- ✅ Dev Cognito pool created by user (`ap-southeast-2`) and wired into both `.env` files
- ✅ JWT auth middleware (aws-jwt-verify: signature, issuer, expiry, token_use=access, client_id) + per-user rate limit
- ✅ Profile module: GET/PATCH /profile (onboarding creates the profile and first goal atomically; partial updates; AI consent field)
- ✅ Goals module: GET/POST /goals, PATCH /goals/:id (goal history kept; profile mirror updated in a transaction)
- ✅ Account deletion: all 10 tables, then Cognito DeleteUser with the user's own token (no IAM permission needed); retryable
- ✅ Web: Amplify Auth (Auth category only), login, register, verify email, resend code, forgot/reset password, sign out (+ all devices)
- ✅ Web: route guards (auth, onboarding redirect, public-only), 4-step onboarding with unit conversion, Profile & settings (details, units, timezone, goal change/target, goal history, delete account)
- ✅ Tests: 8 token-rejection cases with locally signed JWTs, profile/goals/account integration tests (including user isolation), form/guard unit tests
- ✅ Live login against the dev pool confirmed by user (2026-12-18)
- ✅ Fixes from live testing: Cognito region derived from pool ID; first-login new-password challenge; specific messages for expired temporary password / disabled user
- ✅ OpenAPI generation — delivered in Phase 3

Verified 2026-12-18: 67 unit + 20 integration tests pass; lint, typecheck and build clean.

## Phase 3 — Exercises and routines ✅

- ✅ Seed catalogue: 92 system exercises (`sys_<slug>`), validated by schema on seed and in a unit test; seeding is idempotent
- ✅ Exercises module: library (system + own custom, search, muscle and owner filters), custom create/edit/archive (limit 200), `trackingType` locked once used in history or an active routine, system exercises read-only (403)
- ✅ Routines module: create/edit with optimistic `expectedVersion`, archive (clears days), duplicate, ordered exercises with per-type targets, one routine per weekday (assigning a day moves it atomically from the other routine), 50 active limit
- ✅ OpenAPI 3.1 from shared Zod schemas: `docs/openapi.json` + dev-only `GET /api/v1/docs/openapi.json`; test checks every mounted route is documented
- ✅ Web: Workout hub (today's routine by profile timezone, week strip, routines list with edit/duplicate/archive, archived view), routine editor (weekday chips with conflict notice, exercise picker with multi-select and inline custom exercise, sets/reps/weight in display units/duration/rest, reorder, unsaved-changes guard), exercise library and detail pages
- ✅ Per-set targets (user request, 2026-12-18): each routine exercise holds 1–20 sets with their own reps/weight (or duration); add/remove sets, new sets copy the last one; routines saved earlier are expanded on read
- ✅ "Start workout" enabled in Phase 4

Verified 2026-12-18: 80 unit + 38 integration tests pass; lint, typecheck and build clean.

## Phase 4 — Workout tracking ✅

- ✅ Shared: workout schemas, types and `calc/workout.ts` (set completion rule, per-exercise metrics: volume, top set with rep tie-break, reps, durations; session summary) with unit tests
- ✅ Sessions API: start (from routine with per-set targets pre-filled, or empty), one active session per user (conditional transaction on `Users.activeSessionId`, stale pointer self-repair), get active + previous performance, autosave with optimistic version, complete (idempotent, race-safe), discard (idempotent), edit completed (history replaced), delete (history removed)
- ✅ ExerciseHistory projection written in the completion transaction (exercise added twice is merged)
- ✅ Web: start from today's routine, any routine or empty; resume banner; active workout (elapsed timer, last-time values per set, one-tap "done" fills planned values, add/remove sets, add/skip/reorder/remove exercises, notes, rest timer with ±15 s and vibration); debounced autosave with one request in flight, local draft, offline retry, conflict choice, save on app background, close warning; summary page; edit and delete completed workouts
- ✅ Tests: calc unit tests; 11 session integration tests (ownership, conflicts, idempotency, history, validation); sync engine, draft reconciliation (resume after reload) and set-row component tests
- ⏳ Playwright resume smoke test — needs a test Cognito user; moved to Phase 8 (the resume logic is covered by unit tests)
- ⏳ PR calculation and `newPrs` in the summary — Phase 5 as planned; quick +/− steppers replaced by one-tap fill from target/last time (numeric keyboard for changes)

Verified 2026-12-18: 107 unit + 49 integration tests pass; lint, typecheck and build clean.

## Phase 5 — History, PRs, progress ✅

- ✅ Shared: `calc/records.ts` (all PR types from the PRD, recomputed from history, earlier-wins ties, reps at each weight capped at 50) and "new records at the time" for a session; `calc/progress.ts` (weight change, %, to target, period change); calendar helpers and period ranges
- ✅ Records API: PR items recomputed after complete, edit (old ∪ new exercises) and delete; `newPrs` stored in the summary with `derivedState` repair on read; `GET /records` with the 10 most recent; `GET /exercises/:id/history` (paginated, with the PR item)
- ✅ History API: `GET /workouts` on the sparse GSI with local-date filters (DST-aware UTC bounds) and cursors checked against the signed-in user
- ✅ Progress API: one entry per date, no future dates, CRUD keeping the profile's current weight in step (newest point, falls back to the onboarding weight on delete), stats per period
- ✅ Web: workout history (month groups, date filter, load more) and detail; new PRs on the summary; exercise page with records, metric chart and past-workouts table; records page; progress page (stats, 1W/1M/3M/All, weight chart with target line, measurement small multiples, entries list, log/edit/delete dialog in display units)
- ✅ Tests: PR/progress/date unit tests; 13 integration tests (PR recompute on edit and delete, new PRs, history pagination and cursor isolation, progress current-weight rules); dialog and formatting tests; chart checked visually in light and dark
- ⏳ If the best-effort PR recompute after a delete fails, PRs stay stale until that exercise's next workout or edit (no background job in the MVP)

Verified 2026-12-18: 130 unit + 62 integration tests pass; lint, typecheck and build clean.

## Phase 6 — AI coach ⏳

- ⏳ Provider interface, OpenAI + Mock providers
- ⏳ Context builder, prompt manager
- ⏳ Conversations/messages, SSE streaming
- ⏳ Quota, burst limit, consent, rolling summary
- ⏳ Coach UI

## Phase 7 — Dashboard, UI, PWA ⏳

- ⏳ Dashboard API + UI
- ⏳ Empty/loading/error states, responsive + a11y pass
- ⏳ PWA manifest, icons, service worker, offline state

## Phase 8 — Testing and deployment ⏳

- ⏳ E2E journey, security suite, audit
- ⏳ CloudFormation templates, nginx, deploy workflow
- ⏳ Cost approval → provisioning → deploy → monitoring

## Acceptance criteria (spec §16)

- ⏳ Register & secure login · ⏳ Onboarding · ⏳ Routines · ⏳ Record workouts · ⏳ Resume workouts
- ⏳ Accurate history · ⏳ Correct PRs · ⏳ Weight tracking · ⏳ Personalized AI · ⏳ Secure AI storage
- ⏳ Accurate dashboard · ⏳ Data isolation · ⏳ Mobile + desktop · ⏳ PWA installable
- ⏳ Automated tests pass · ⏳ Deployment docs · ⏳ Secure AWS deployment
