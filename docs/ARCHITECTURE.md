# FitCircle AI — Architecture

Status: **Draft for approval (Phase 0)**

## 1. System overview

```mermaid
flowchart LR
  subgraph Client["Browser / installed PWA"]
    SPA["React SPA (Vite)\nTanStack Query · Zustand\nService worker"]
  end
  SPA -- "Cognito SRP auth\n(aws-amplify/auth)" --> COG[(Amazon Cognito\nUser Pool)]
  SPA -- "HTTPS REST + SSE\nBearer access token" --> NGX[Nginx\nTLS · web app · proxy]
  subgraph EC2["EC2 instance (Docker)"]
    NGX --> API["Express API\nmodular monolith"]
  end
  API -- "verify JWT (JWKS)" --> COG
  API -- "AWS SDK v3\nDocument Client" --> DDB[(DynamoDB\non-demand)]
  API -- "Responses API\n(streaming)" --> OAI[(OpenAI)]
  API -- "logs" --> CW[(CloudWatch Logs)]
  NGX -. serves the built app .-> SPA
```

- **Frontend:** a static SPA served by Nginx on the same EC2 instance and hostname as the API (decision 27). It talks to Cognito directly for authentication and to the API (same origin, `/api`) for everything else.
- **Backend:** a single Express/TypeScript service in Docker on one EC2 instance behind Nginx (TLS termination, SSE-friendly proxying). Nginx runs from the web image, which holds the built app.
- **Data:** DynamoDB tables with a per-environment prefix. DynamoDB Local is used in development.
- **AI:** OpenAI through a provider-agnostic interface. All context is built server-side.

There are no load balancers, Redis, queues or microservices. A single instance is an accepted single point of failure for the MVP (recovery: EC2 auto-recovery plus redeploy from CI).

## 2. Technology choices

| Concern       | Choice                                                                                                                                       | Notes                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Monorepo      | **pnpm workspaces**                                                                                                                          | `apps/web`, `apps/api`, `packages/shared`                                                          |
| Runtime       | Node.js LTS (≥ 24)                                                                                                                           | Docker image pinned to an LTS tag                                                                  |
| Frontend      | React + Vite + TS, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Zustand, React Hook Form, Zod, Recharts, Lucide, `vite-plugin-pwa` |                                                                                                    |
| Frontend auth | `aws-amplify` (**Auth category only**, v6 modular imports)                                                                                   | The Amplify JS library talks to the Cognito pool directly. It is not the Amplify backend framework |
| Backend       | Express, Zod, Helmet, CORS, `express-rate-limit`, **pino** (structured logs with redaction), AWS SDK v3, `aws-jwt-verify`, OpenAI SDK        |                                                                                                    |
| IDs           | **ULID**                                                                                                                                     | Time-ordered, sortable as DynamoDB sort keys                                                       |
| Dates         | `date-fns` + `date-fns-tz`                                                                                                                   | Timezone-aware calendar math                                                                       |
| Testing       | Vitest, Supertest, Playwright                                                                                                                | DynamoDB Local for integration tests                                                               |
| API docs      | OpenAPI 3.1 generated from shared Zod schemas                                                                                                | Served at `/api/v1/docs/openapi.json` outside production; committed as `docs/openapi.json`         |
| Lint/format   | ESLint (typescript-eslint) + Prettier                                                                                                        |                                                                                                    |
| IaC           | CloudFormation templates in `infrastructure/` _(Decision D10)_                                                                               |                                                                                                    |

**Implementation notes (Phase 1):**

- TypeScript is pinned to `~6.0`, because typescript-eslint doesn't support TS 7 yet.
- `packages/shared` is consumed as TypeScript source. Vite, Vitest and tsx compile it directly, and the API production build bundles it with tsup.
- pnpm only allows install scripts for allow-listed packages (`allowBuilds` in `pnpm-workspace.yaml`); currently that's just esbuild.
- Express 5 makes `req.query` read-only, so the `validate` middleware stores parsed input on `req.valid`.

## 3. Repository layout

```text
fitcircle-ai/
├── apps/
│   ├── web/                     # React PWA
│   │   └── src/
│   │       ├── components/      # shadcn/ui + shared UI (EmptyState, ConfirmDialog, …)
│   │       ├── features/        # auth, onboarding, dashboard, exercises, routines,
│   │       │                    # workout, history, progress, coach, profile
│   │       │   └── <feature>/   # components, hooks (queries/mutations), api.ts, pages
│   │       ├── hooks/           # cross-cutting hooks (useUnits, useOnline, …)
│   │       ├── layouts/         # AppShell (bottom nav / sidebar), AuthLayout
│   │       ├── routes/          # router config, guards (RequireAuth, RequireOnboarding)
│   │       ├── services/        # apiClient (fetch + token), sseClient, auth wrapper
│   │       ├── stores/          # Zustand: activeWorkout draft, ui prefs
│   │       └── utils/           # unit conversion display helpers, formatters
│   └── api/
│       ├── src/
│       │   ├── config/          # env schema (Zod), config object
│       │   ├── middleware/      # auth, requestId, rateLimit, validate, errorHandler
│       │   ├── modules/
│       │   │   ├── profile/  goals/  exercises/  routines/  workouts/
│       │   │   ├── records/  progress/  dashboard/  account/  health/
│       │   │   └── ai/          # provider/, context/, prompts/, conversations/, streaming/
│       │   │       each module: routes.ts controller.ts service.ts repository.ts
│       │   │                    schemas.ts types.ts __tests__/
│       │   ├── database/        # client, table definitions, init + seed scripts, seed data
│       │   ├── utils/           # errors, pagination cursor, time, ulid
│       │   ├── app.ts           # express app factory (DI of deps for tests)
│       │   └── server.ts        # bootstrap
│       ├── Dockerfile
│       └── package.json
├── packages/shared/
│   └── src/ types/ schemas/ constants/ calc/   # calc = pure metric functions (volume, PRs, …)
├── infrastructure/              # CloudFormation templates, nginx.conf, compose.yaml
├── docs/  .github/workflows/  docker-compose.yml  .env.example  CLAUDE.md  README.md  TASKS.md
```

**Shared package:** Zod request schemas, enums (goals, muscle groups, tracking types), API response types, unit conversion functions and **pure calculation functions** (volume, PRs, consistency, weight change). The frontend can show live session totals with the same code the backend uses, so the two always agree. The backend stays the source of truth for persisted values.

## 4. Backend design

### 4.1 Layering

```
route → validate(zod) → controller → service → repository → DynamoDB
```

- **Routes** declare the path, middleware and controller only.
- **Controllers** translate HTTP to and from service calls and contain no business logic.
- **Services** hold all business rules, orchestration, calculations (through `shared/calc`) and transactions.
- **Repositories** hold all DynamoDB access. **Every private repository method takes `userId` as its first argument** and builds the key from it, so cross-user access is structurally impossible.
- Dependencies are wired in `app.ts` through a small factory (`createApp(deps)`) so tests can inject DynamoDB Local, a fake JWT verifier and the mock AI provider. No DI framework.

### 4.2 Cross-cutting middleware (in order)

1. `requestId` (UUID, echoed in the `X-Request-Id` header and in logs)
2. `pino-http` logger with redaction (`authorization`, `cookie`, token fields, `password`, `content` of AI messages)
3. `helmet`, `cors` (allowlist from `FRONTEND_URL`), `express.json({ limit: '100kb' })`
4. Global rate limiter (per IP)
5. `/api/v1/health` (unauthenticated)
6. `authenticate`: verifies the Cognito **access** token with `aws-jwt-verify` (signature through cached JWKS, `iss`, `exp`, `token_use=access`, `client_id`) and sets `req.auth = { userId: sub }`
7. Per-user rate limiter
8. Module routers
9. 404, then the central `errorHandler` (maps `AppError` and `ZodError` to the standard envelope and hides stack traces in production)

### 4.3 Error model

`AppError(code, httpStatus, message, details?)` with codes such as `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VERSION_CONFLICT`, `RATE_LIMITED`, `AI_UNAVAILABLE`, `AI_QUOTA_EXCEEDED`, `CONSENT_REQUIRED` and `INTERNAL`. See API.md.

### 4.4 Configuration

The env is parsed with Zod at startup and the process **fails fast** if it is invalid. Production secrets (`OPENAI_API_KEY`) come from SSM Parameter Store (SecureString) and are injected into the container env at deploy time. There are no static AWS keys in production: the SDK uses the EC2 instance role.

## 5. Key flows

### 5.1 Active workout: autosave and resume

```mermaid
sequenceDiagram
  participant UI as Active Workout UI
  participant LS as Local draft (localStorage)
  participant API
  participant DB as DynamoDB
  UI->>API: POST /workouts {routineId}
  API->>DB: TransactWrite: Put session(v1) + Users.activeSessionId (cond: none active)
  API-->>UI: session v1 + previousPerformance
  loop each edit
    UI->>LS: save draft immediately
    UI->>API: PATCH /workouts/:id {expectedVersion, exercises, notes} (debounced ~1.5s)
    API->>DB: Update ... ConditionExpression version = :expected AND status = in_progress
    API-->>UI: v(n+1)  (or 409 VERSION_CONFLICT → refetch and reconcile)
  end
  Note over UI: refresh / reopen
  UI->>API: GET /workouts/active
  UI->>LS: compare draft.version vs server.version → if the draft is newer and unsynced, resend it
```

- PATCH sends the **full session body** (exercises and notes). Sessions are small, and full replacement plus a version check is simpler and safer than field-level patches.
- The client serializes saves: one request in flight, with the latest state queued.
- A 409 means another device saved first. The client loads the server copy and asks the user which to keep (rare at this scale).
- `beforeunload` warns about unsynced changes. The service worker never caches API responses.

### 5.2 Workout completion (idempotent)

1. `POST /workouts/:id/complete`
2. Service loads the session. If it is already `completed`, return the stored summary with **200** (idempotent). If it is `discarded`, return 409.
3. Compute the summary and per-exercise metrics with `shared/calc`.
4. **TransactWrite:** update the session to `completed` (condition `status = in_progress`), put one `ExerciseHistory` item per performed exercise, and clear `Users.activeSessionId` (condition that it equals this session). Max ~32 items, within the 100-item limit.
5. Recompute `PersonalRecords` for the affected exercises from `ExerciseHistory`. The recompute is deterministic, so it is idempotent. The session carries `derivedState: 'pending' → 'ok'`. If step 5 fails, the next complete call or a read repairs it.
6. Return the summary, including PRs newly achieved in this session.

If two concurrent completions race, one wins the condition in step 4 and the other re-reads and returns the same result.

### 5.3 Edit or delete a completed workout

Replace (or delete) the session's `ExerciseHistory` items in one transaction, then recompute PRs for the **union** of the old and new exercise IDs.

### 5.4 AI message

See AI_INTEGRATION.md.

## 6. Frontend design

### 6.1 Routes

| Path                                                       | Page                                                               | Guard            |
| ---------------------------------------------------------- | ------------------------------------------------------------------ | ---------------- |
| `/login`, `/register`, `/verify-email`, `/forgot-password` | Auth pages                                                         | Public only      |
| `/onboarding`                                              | Multi-step onboarding (4 steps)                                    | Auth             |
| `/`                                                        | Dashboard                                                          | Auth + onboarded |
| `/workout`                                                 | Workout hub: today's routine, start, routines list                 | 〃               |
| `/workout/active`                                          | Active workout                                                     | 〃               |
| `/workout/:id/summary`                                     | Workout summary                                                    | 〃               |
| `/workout/:id/edit`                                        | Edit a completed workout (explicit save, no autosave)              | 〃               |
| `/routines/new`, `/routines/:id/edit`                      | Routine editor                                                     | 〃               |
| `/exercises`, `/exercises/:id`                             | Library, exercise performance details                              | 〃               |
| `/history`, `/history/:id`                                 | Workout history and detail                                         | 〃               |
| `/progress`                                                | Weight and measurements, charts                                    | 〃               |
| `/records`                                                 | Personal records (also reachable from Progress)                    | 〃               |
| `/coach`, `/coach/:conversationId`                         | AI coach                                                           | 〃               |
| `/profile`                                                 | Profile, goals, units, timezone, theme, AI consent, delete account | 〃               |

**Navigation:** a mobile bottom bar (Home · Workout · Progress · AI Coach · Profile) and a desktop sidebar from 1024px up. History, Exercises and Records sit under Workout and Progress.

### 6.2 State

- **Server state:** TanStack Query, with query keys per resource and invalidation after mutations.
- **Client state (Zustand):** the active-workout draft (persisted to localStorage, key `fitcircle-workout-draft`, tied to the user ID) and theme. The working copy and save queue live in `features/workout/syncEngine.ts`: a plain class (debounced 1.5 s, one request in flight, retry every 5 s when offline) bound to React with `useSyncExternalStore`.
- **Forms:** React Hook Form with Zod resolvers from `packages/shared`.

### 6.3 Auth handling

The Amplify Auth `fetchAuthSession()` call supplies the access token for each API request and refreshes it transparently. On a 401 the client signs out and redirects to `/login`. `RequireOnboarding` checks `profile.onboardingCompletedAt`.

### 6.4 PWA

`vite-plugin-pwa` (Workbox) precaches the static assets only. `/api/*` uses **NetworkOnly**, so no API caching. The app has a manifest, maskable and Apple touch icons (`apps/web/scripts/generate-icons.sh`) and an offline banner. The offline fallback is the precached app shell: any deep link opens offline, and pages show their own error state for data they can't load. A new version waits for the user to choose **Reload** (a toast), so an update never interrupts a workout. A banner on other pages links back to a workout whose changes are only on the device. The active workout keeps working offline against the local draft and syncs when the connection returns. This is the only offline write path, and it is limited to the one active session. It is **not** general offline sync.

## 7. Architectural decision records (summary)

| ADR | Decision                                                                                                      | Reason                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Modular monolith, single EC2 container                                                                        | Lowest operational overhead at 5–10 users                                                                                                                                                                                                     |
| 2   | Multi-table DynamoDB plus an **ExerciseHistory projection** table                                             | Per-exercise history and PR recompute must not scan sessions _(D1)_                                                                                                                                                                           |
| 3   | Full-document PATCH with optimistic `version` for sessions                                                    | Simple, safe autosave and stale-write protection                                                                                                                                                                                              |
| 4   | Snapshots of exercise and routine data in sessions                                                            | History immutable against routine or exercise edits                                                                                                                                                                                           |
| 5   | Deterministic calculations in `packages/shared/calc`                                                          | Identical results in the UI and API, unit-testable, no AI arithmetic                                                                                                                                                                          |
| 6   | Bearer tokens via Amplify Auth (localStorage) plus a strict CSP                                               | Avoids a BFF and cookie-session complexity _(D3)_                                                                                                                                                                                             |
| 7   | SSE over `fetch` streaming (POST)                                                                             | Needs an Authorization header and a POST body, which EventSource cannot send                                                                                                                                                                  |
| 8   | In-memory `express-rate-limit` plus a DynamoDB-backed daily AI quota                                          | Single instance, so no Redis needed. The quota must survive restarts                                                                                                                                                                          |
| 9   | Context built by deterministic retrieval rules, no RAG or vector DB                                           | Meets the spec and is cheap, predictable and testable                                                                                                                                                                                         |
| 10  | Routine targets are per set (`sets[]`), not one sets × reps × weight                                          | Users plan pyramids and drop sets; matches the session `target` per set. Old items are expanded on read                                                                                                                                       |
| 11  | Active-workout draft in localStorage, not IndexedDB                                                           | One session is at most ~70 KB; synchronous, no extra dependency. Draft kept on sign-out only if unsynced                                                                                                                                      |
| 12  | Workout set and entry IDs are generated by the client (ULID)                                                  | Autosave sends the full body repeatedly; stable IDs avoid remapping. The API validates format and uniqueness                                                                                                                                  |
| 13  | "New PR" means beaten compared with earlier workouts only                                                     | Editing an old workout never changes later badges; first-ever performances and ties are not records                                                                                                                                           |
| 14  | Charts: single-series lines in `--chart-1`, measurements as small multiples, Recharts lazy-loaded             | No multi-colour palette needed; the dark step is validated separately. Keeps Recharts (~117 KB gz) off pages without charts                                                                                                                   |
| 15  | AI checks before the stream, reply over SSE after                                                             | Quota, ownership and burst limit return normal JSON errors; once `meta` is sent, failures are `error` events and the reply is saved                                                                                                           |
| 16  | Rolling summary in batches of 6, in the background                                                            | One summary call per ~3 exchanges instead of per message; never delays or fails a reply                                                                                                                                                       |
| 17  | Coach markdown rendered by a small in-house parser to React elements                                          | No raw HTML from model output (no `dangerouslySetInnerHTML`, no extra dependency); links shown as text                                                                                                                                        |
| 18  | Dashboard consistency uses 4 full Mon–Sun weeks, capped at 100%                                               | Matches PRD §4.8 exactly; the coach keeps its rolling window (it explains trends, the dashboard scores)                                                                                                                                       |
| 19  | Dashboard week chart is plain HTML/CSS bars                                                                   | Keeps Recharts (~117 KB gz) off the home page; one series, so no legend; a screen-reader table carries the data                                                                                                                               |
| 20  | Service worker updates on user prompt, not automatically                                                      | Reloading mid-workout would be jarring; the draft is safe either way                                                                                                                                                                          |
| 21  | 44px buttons on touch screens only (`pointer-coarse:`)                                                        | PRD touch-target rule without bloating dense desktop layouts                                                                                                                                                                                  |
| 22  | E2E runs on its own local stack (API :4100, web :5174, `fitcircle-e2e` tables, mock AI)                       | Each run resets its tables, so one fixed test account repeats onboarding; dev data is never touched                                                                                                                                           |
| 23  | Only the idempotent seed may write to production tables, and only with `--confirm-production`                 | System exercises must reach prod; creating and resetting tables stays with CloudFormation                                                                                                                                                     |
| 24  | The EC2 role lists per-item DynamoDB actions; transactions need no extra action                               | IAM has no `TransactWriteItems` action: each item is checked as Put/Update/Delete/ConditionCheck. A unit test keeps the role in step with the code                                                                                            |
| 25  | Deploys go through SSM Run Command, carrying `infrastructure/server/` in the command                          | No SSH port, no S3 bucket; the instance always runs the server files from the deployed commit, and the image is pinned by digest                                                                                                              |
| 26  | Nginx and certbot run in Docker beside the API                                                                | One `docker compose` file describes the whole server; TLS renewal is a cron job on the host                                                                                                                                                   |
| 27  | The web app is served by Nginx on the EC2 instance (web image = built app + stock nginx), not Amplify Hosting | One hostname, certificate and deploy for the whole app; no CORS between app and API; app and API roll back together. Costs nothing extra. No CDN: fine for a small group near the region, and if the server is down the app can't work anyway |
| 28  | A workout logged after training is completed with explicit start and finish times, today only                 | Fixes duration and clock times when sets are typed in afterwards; checked against the user's timezone so nothing can be backdated to another day (keeps streaks honest)                                                                       |
