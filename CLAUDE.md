# CLAUDE.md — FitCircle AI

Mobile-first AI fitness companion PWA for a small group of gym friends. The full spec is in `docs/`. The task status is in `TASKS.md`.

## Working rules

- **Phase-gated:** implement one phase at a time (docs/DEVELOPMENT_PLAN.md). Don't start the next phase without the user's approval.
- **Scope:** only the 8 MVP modules (docs/PRD.md). Ask before adding any product functionality.
- **No paid cloud resources, billing changes, production deploys or destructive operations** without explicit approval.
- Run the relevant tests after each change. Don't mark anything complete unless its tests pass. Update `TASKS.md` after each phase.
- Keep the docs consistent with the code. Record architectural decisions in docs/ARCHITECTURE.md §7.
- Prefer simple solutions. No Kubernetes, Redis, microservices, load balancers, vector DBs, LangChain or MongoDB.

## Stack

pnpm monorepo: `apps/web` (React, Vite, TS, Tailwind, shadcn/ui, TanStack Query, Zustand, RHF+Zod, Recharts, PWA), `apps/api` (Express, TS, Zod, AWS SDK v3 DynamoDB Document Client, aws-jwt-verify, OpenAI SDK, pino) and `packages/shared` (schemas, types, constants, pure `calc/`).

## Backend conventions

- Module layout: `routes → controller → service → repository`. Business logic lives only in services, DynamoDB access only in repositories.
- **Every private repository method takes `userId` first.** Never read a user ID from the request body, query or params. Use `req.auth.userId` from the verified Cognito access token.
- Missing and not-owned resources both return 404. Validate pagination cursors against the authenticated partition.
- Zod `.strict()` validation on every input. Use the standard response envelope `{ data, meta }` / `{ error: { code, message, details, requestId } }`.
- Canonical units are kg, cm and seconds. Timestamps are UTC ISO. Calendar math uses the user's IANA timezone.
- All metrics (volume, PRs, weight change, consistency) come from `packages/shared/src/calc`. The AI never calculates facts.
- Workout sessions: optimistic `version` on autosave. Completion is idempotent (conditional transaction plus deterministic PR recompute from ExerciseHistory).
- Never log tokens, passwords, AI message content or notes. Never expose stack traces in production. Never hardcode secrets or the AI model name.

## Commands (available from Phase 1)

```bash
pnpm install
docker compose up -d          # DynamoDB Local
pnpm db:init && pnpm db:seed  # local tables + system exercises
pnpm dev                      # web :5173, api :4000
pnpm test                     # unit + integration
pnpm lint && pnpm typecheck
pnpm --filter web e2e         # Playwright
pnpm --filter @fitcircle/api openapi  # regenerate docs/openapi.json
```
