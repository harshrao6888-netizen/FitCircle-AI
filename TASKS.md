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
- ⏳ Exercise seed catalogue — Phase 3 (seed script exists; catalogue file is empty)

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
- ⏳ OpenAPI generation — moved to Phase 3 alongside the larger exercise and routine contracts

Verified 2026-12-18: 67 unit + 20 integration tests pass; lint, typecheck and build clean.

## Phase 3 — Exercises and routines ⏳

- ⏳ Exercise seed data (~80–100)
- ⏳ Exercises module (library, custom CRUD, search/filter)
- ⏳ Routines module (CRUD, duplicate, archive, reorder, weekday schedule)

## Phase 4 — Workout tracking ⏳

- ⏳ Sessions module (start, active, autosave w/ versioning, complete, discard, edit, delete)
- ⏳ ExerciseHistory projection
- ⏳ Active workout UI, local draft, resume
- ⏳ Workout summary

## Phase 5 — History, PRs, progress ⏳

- ⏳ Workout history + detail
- ⏳ Exercise performance page + charts
- ⏳ PR calculation and recompute; records page
- ⏳ Progress module + charts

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
