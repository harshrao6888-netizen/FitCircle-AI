# FitCircle AI

A mobile-first, installable fitness companion. Plan routines, log workouts set by set, track personal records and body weight, and ask an AI coach questions about your own training data.

> **Status:** Phases 1–5 (foundation, authentication and profile, exercise library and routines, workout tracking, history, records and progress) are implemented and tested locally. Live sign-in needs the dev Cognito pool. See [TASKS.md](TASKS.md).

## Documentation

| Doc                                                  | Contents                                             |
| ---------------------------------------------------- | ---------------------------------------------------- |
| [docs/PRD.md](docs/PRD.md)                           | Product scope, requirements, metric definitions      |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)         | System design, repo layout, key flows, ADRs          |
| [docs/DATABASE.md](docs/DATABASE.md)                 | DynamoDB tables, item shapes, access patterns        |
| [docs/API.md](docs/API.md)                           | REST contracts, errors, pagination, SSE              |
| [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md)     | AI coach architecture, context, safety, costs        |
| [docs/SECURITY.md](docs/SECURITY.md)                 | Threat model, controls, IAM, privacy                 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)             | AWS infrastructure, CI/CD, cost estimate             |
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Phases, estimates, risks, decisions needing approval |

## Stack

React + Vite + TypeScript + Tailwind + shadcn/ui (PWA) · Node.js + Express + TypeScript · AWS DynamoDB · AWS Cognito · OpenAI (provider-agnostic) · Docker + Nginx on EC2 · GitHub Actions.

## Local development

Prerequisites: Node.js LTS (≥ 24), pnpm, Docker, and a **dev Cognito user pool**. Create the pool once from `infrastructure/cognito.yml` (free at this scale; steps in [docs/DEPLOYMENT.md §3.4](docs/DEPLOYMENT.md)), then copy its two outputs into both `.env` files.

```bash
cp .env.example apps/api/.env              # AI_PROVIDER=mock needs no key
cp apps/web/.env.example apps/web/.env
pnpm install
docker compose up -d                       # DynamoDB Local on 127.0.0.1:8000
pnpm db:init && pnpm db:seed               # create local tables, seed 92 system exercises
pnpm dev                                   # web http://localhost:5173 · api http://localhost:4000/api/v1
```

| Command                                                  | Purpose                                      |
| -------------------------------------------------------- | -------------------------------------------- |
| `pnpm test`                                              | Unit tests (all packages)                    |
| `pnpm test:int`                                          | API integration tests (needs DynamoDB Local) |
| `pnpm lint` · `pnpm typecheck` · `pnpm format`           | Code quality                                 |
| `pnpm build`                                             | Production builds                            |
| `pnpm db:reset -- --yes`                                 | Drop and recreate local tables (local only)  |
| `docker compose --profile tools up -d`                   | Optional DynamoDB admin UI on :8001          |
| `docker build -f apps/api/Dockerfile -t fitcircle-api .` | Build the API image                          |
| `pnpm --filter @fitcircle/web e2e`                       | End-to-end journey (Playwright, see below)   |

Put your OpenAI key only in `apps/api/.env` (git-ignored) — never in `apps/web/.env`.

### End-to-end tests

The Playwright journey runs against its own local stack (API on :4100 with `fitcircle-e2e` tables and the mock AI, web on :5174), so your dev data is never touched. It signs in with a dedicated test user on the **dev** Cognito pool:

1. Create the test user once (Cognito console → the dev pool → Create user, with a verified email and a permanent password), or register it in the app.
2. `cp apps/web/.env.e2e.example apps/web/.env.e2e` and fill in `E2E_EMAIL` / `E2E_PASSWORD` (git-ignored).
3. `pnpm --filter @fitcircle/web exec playwright install chromium` (once), then `pnpm --filter @fitcircle/web e2e` with DynamoDB Local running.

Each run resets the `fitcircle-e2e` tables, so the test user goes through onboarding every time.

## Deployment

Production runs on AWS in Sydney (`ap-southeast-2`): one EC2 instance where Nginx (in Docker) serves the web app and proxies `/api` to the API container, plus DynamoDB and Cognito. One hostname serves both. Templates, server files and workflows are in `infrastructure/` and `.github/workflows/`; the step-by-step runbook is [docs/DEPLOYMENT.md §6](docs/DEPLOYMENT.md). Nothing is provisioned without explicit approval.
