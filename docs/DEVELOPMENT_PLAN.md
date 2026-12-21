# FitCircle AI — Development Plan

Status: **Draft for approval (Phase 0)**

Each phase ends with its tests passing, TASKS.md updated, and a short report covering what was built, how it works, its limitations and any security notes. **Each new phase starts only after approval.**

## 1. Phases

### Phase 1 — Foundation (est. 1.5–2 days)

- pnpm monorepo, TypeScript project references, ESLint and Prettier, Vitest workspace.
- `packages/shared` scaffold (enums, unit conversion, `calc/` stubs with tests).
- `apps/api`: app factory, env validation, pino, helmet, CORS, rate limit, error handler, `/health`, OpenAPI generation scaffold.
- `apps/web`: Vite, Tailwind, shadcn/ui, router, TanStack Query, theme (dark and light), AppShell with bottom nav and sidebar.
- `docker-compose.yml` (DynamoDB Local plus optional DynamoDB Admin UI), `db:init`, `db:seed`, `db:reset`.
- `.env.example` files, `.gitignore`, CI workflow (lint, typecheck, test, build).
- **Exit:** `pnpm dev` runs web, API and the local DB; `pnpm test` passes; CI is green.

### Phase 2 — Authentication and profile (est. 2.5–3 days)

- Dev Cognito pool (template in `infrastructure/cognito.yml`, created with approval).
- Frontend: register, verify, login, forgot and reset password, logout, guards, onboarding (4 steps), profile and settings (units, timezone, theme).
- Backend: JWT middleware (with an injectable verifier for tests), profile and goals modules, account deletion.
- **Tests:** middleware token matrix, profile and goal integration tests, validation unit tests.

### Phase 3 — Exercise library and routines (est. 2–3 days)

- Seed data (about 80–100 exercises), exercise CRUD (custom), search and filter UI.
- Routine CRUD, duplicate, archive, reorder (drag handles plus up/down buttons for accessibility), weekday assignment with uniqueness.
- **Tests:** exercise ownership, routine operations, day-uniqueness transaction.

### Phase 4 — Workout tracking (est. 3.5–4.5 days)

- Session start (routine, scheduled or empty), active workout UI (large set rows, quick +/- steppers, previous values, rest timer display), autosave with versioning, local draft and resume, complete, discard, summary, edit or delete completed workouts.
- ExerciseHistory projection and `calc` volume functions.
- **Tests:** volume calculations, autosave conflicts, idempotent completion, resume after reload (Playwright smoke).

### Phase 5 — History, PRs and progress (est. 2.5–3 days)

- History list with date filter, workout detail, exercise performance page with charts, PR calculation and recompute, records page.
- Progress log CRUD, stats, charts, period filters.
- **Tests:** PR calculations (including edit and delete recompute), weight change, progress integration tests.

### Phase 6 — AI coach (est. 3–4 days)

- Provider interface, OpenAI and Mock providers, context builder, prompt manager, conversations and messages, SSE streaming (API and client), quota and burst limits, consent flow, rolling summary, coach UI.
- **Tests:** context preparation, ownership, quota, consent isolation, outage handling.

### Phase 7 — Dashboard, UI refinement and PWA (est. 2–3 days)

- Dashboard endpoint and UI, empty states, skeletons, toasts, confirm dialogs, responsive pass, accessibility pass.
- PWA manifest, icons, service worker (static assets only), offline banner, unsynced-workout guard.
- **Tests:** consistency calculation, dashboard integration, PWA check. (Lighthouse 12 dropped its PWA category, so Chrome's own installability check is used instead: no manifest or installability errors, service worker active, app shell loads offline.)

### Phase 8 — Testing, security review and deployment (est. 3–4 days, plus waiting on approvals)

- Full E2E journey, security test suite, `pnpm audit`, manual mobile testing (iOS Safari, Android Chrome).
- CloudFormation templates, Nginx config, deploy workflow, monitoring.
- **Approval gate**, then provisioning (DEPLOYMENT §6) and production smoke test.

**Total estimate: about 20–27 focused development days.** This assumes the decisions in §5 are made early and doesn't include waiting on approvals or account setup.

## 2. Test strategy summary

| Level       | Tooling                             | Scope                                                                                                                |
| ----------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest                              | `shared/calc` (volume, PRs, weight change, consistency, unit conversion), Zod schemas, context builder, intent rules |
| Integration | Vitest + Supertest + DynamoDB Local | Every module's routes through repositories. Auth uses a locally generated JWKS key pair and an injected verifier     |
| E2E         | Playwright                          | The spec §12 journey on mobile and desktop viewports                                                                 |
| Security    | Integration suite                   | See SECURITY §4                                                                                                      |

## 3. Definition of done (per module)

Code reviewed against CLAUDE.md rules · validation on all inputs · unit and integration tests pass · loading, empty and error states present · docs and OpenAPI updated · TASKS.md updated.

## 4. Technical risks

| Risk                                                                          | Impact                                           | Mitigation                                                                                                            |
| ----------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| E2E email verification with real Cognito                                      | E2E can't read the verification email            | Test-only helper calls `AdminConfirmSignUp` on the **dev** pool (needs dev IAM credentials locally and in CI) _(D11)_ |
| SSE buffered by proxies                                                       | Streaming appears frozen                         | `proxy_buffering off`, `X-Accel-Buffering: no`, heartbeats. Nginx serves both the app and the API                     |
| Timezone and DST edge cases                                                   | Wrong "today" or week counts                     | All calendar math uses `date-fns-tz` with the stored IANA timezone. Unit tests across DST transitions                 |
| Two devices editing one active workout                                        | Lost sets                                        | Version check with a 409, plus a reconcile prompt                                                                     |
| iOS PWA limitations                                                           | Limited install, background and storage behavior | No reliance on background sync. Install instructions for iOS                                                          |
| Single EC2 instance                                                           | Downtime during deploys or failures              | Brief restarts accepted. Auto-recover alarm. The client autosave queue retries                                        |
| Token storage in localStorage                                                 | XSS could steal tokens                           | Strict CSP and hygiene _(D3)_                                                                                         |
| AI hallucinating user facts                                                   | Misleading coaching                              | Grounding prompt, computed stats only, "From your logs" separation, manual evaluation set                             |
| Library versions (Tailwind v4 with shadcn, Zod v4 with the OpenAPI generator) | Setup friction                                   | Pin versions in Phase 1. Hand-written OpenAPI fallback                                                                |
| Cognito default email limit (about 50/day)                                    | Verification emails throttled                    | Fine for 10 users. SES later if needed                                                                                |

## 5. Decisions requiring approval

| ID      | Decision                                                                 | Recommendation                                                                                                                                                                                        |
| ------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D1**  | Add a 10th table **ExerciseHistory** (projection) beside the 9 specified | **Yes.** Needed for per-exercise history and PR recompute without scans                                                                                                                               |
| **D2**  | Package manager                                                          | **pnpm workspaces**                                                                                                                                                                                   |
| **D3**  | Token storage                                                            | **Amplify Auth with localStorage plus a strict CSP** for the MVP. A BFF with httpOnly cookies is a later upgrade                                                                                      |
| **D4**  | Weekly schedule model                                                    | **Weekdays assigned on routines, at most one routine per weekday.** Unassigned days are rest days. No extra endpoint                                                                                  |
| **D5**  | Progress entries                                                         | **One entry per local date** (matches the `date` sort key). Re-logging the same day edits it                                                                                                          |
| **D6**  | Week definition                                                          | **Monday–Sunday** in the user's timezone                                                                                                                                                              |
| **D7**  | Age storage                                                              | Ask for age and store **birthYear** (stays current). Alternative: ask for date of birth                                                                                                               |
| **D8**  | API domain and TLS                                                       | Need a domain or subdomain for Let's Encrypt. ✅ **Resolved:** one hostname for the app and the API: `fitcircle.harsh-yadav.in`                                                                       |
| **D9**  | EC2 size                                                                 | ✅ **Resolved:** **t4g.micro** with 1 GB swap (~$4–7/month); t4g.small remains a template option                                                                                                      |
| **D10** | IaC                                                                      | **CloudFormation** YAML templates (AWS-native, no extra tooling). Alternatives: CDK or Terraform                                                                                                      |
| **D11** | E2E auth                                                                 | ✅ **Resolved:** a **dedicated test account** on the dev pool (credentials in `apps/web/.env.e2e` and GitHub secrets); no IAM credentials needed. Sign-up and verification stay covered by unit tests |
| **D12** | AI declined-consent behavior                                             | **General mode** (no personal data) instead of blocking the coach                                                                                                                                     |
| **D13** | Container registry                                                       | **GHCR** (free) instead of ECR, to avoid another AWS service                                                                                                                                          |
| **D14** | AI model                                                                 | `OPENAI_MODEL` is set via env. ✅ **Resolved:** OpenAI, and the user has an API key. Model to be chosen before Phase 6                                                                                |
| **D15** | Dev Cognito pool                                                         | Approve creating a **dev** Cognito user pool in your AWS account (no cost at this scale) in Phase 2                                                                                                   |
| **D16** | Custom exercise deletion                                                 | **Archive** (hidden, history preserved) instead of hard delete                                                                                                                                        |
