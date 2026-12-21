# FitCircle AI — Deployment and Infrastructure

Status: **Templates, server files and workflows are written and checked (Phase 8). Nothing has been provisioned.** No paid AWS resources, billing changes or production deployments happen without explicit approval.

Decisions: region **ap-south-1**, instance **t4g.micro** (D9), API host **`api.<your domain>`** (D8, the exact hostname is given at the approval step), E2E with a **dedicated test account** (D11).

## 1. Environments

|          | Development                                                 | Production                                |
| -------- | ----------------------------------------------------------- | ----------------------------------------- |
| Frontend | Vite dev server `localhost:5173`                            | Amplify Hosting (main branch)             |
| Backend  | `pnpm dev` on `localhost:4000`                              | Docker on EC2 behind Nginx (HTTPS)        |
| Database | DynamoDB Local (docker-compose) with prefix `fitcircle-dev` | AWS DynamoDB with prefix `fitcircle-prod` |
| Auth     | **Dev Cognito user pool** (real AWS; free at this scale)    | Prod Cognito user pool                    |
| AI       | `AI_PROVIDER=mock` by default, or OpenAI with a dev key     | OpenAI with a prod key (SSM)              |
| Region   | `ap-south-1` (configurable)                                 | `ap-south-1` (configurable)               |

## 2. Production architecture

```
GitHub ──(push main)──► Amplify Hosting ──► https://<app>.amplifyapp.com (or custom domain)
   │
   └──(GitHub Actions)── build+test ─► build image ─► GHCR ─► (OIDC) SSM Run Command ─► EC2
                                                                 │
EC2 t4g.micro + 1 GB swap (Amazon Linux 2023, arm64), Elastic IP, SG: 80/443 only
 ├─ nginx (TLS via Let's Encrypt/certbot, HSTS, SSE: proxy_buffering off, limit_req)
 └─ api container (restart: unless-stopped, awslogs → CloudWatch, IAM instance role)
DynamoDB (10 tables, on-demand, PITR, deletion protection) · Cognito (prod pool)
SSM Parameter Store (/fitcircle/prod/*) · CloudWatch Logs + alarms · AWS Budgets
```

## 3. Components

### 3.1 Frontend (Amplify Hosting)

- Connect the GitHub repo and set the app root to `apps/web` (monorepo setting).
- Build: `corepack enable && pnpm install --frozen-lockfile && pnpm --filter web build`. Artifacts go to `apps/web/dist`.
- Environment variables: `VITE_API_BASE_URL`, `VITE_AWS_REGION`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`.
- SPA rewrite: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff2?|ttf|map|json|webmanifest)$)([^.]+$)/>` → `/index.html` (200).
- Custom headers: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, and `Cache-Control: no-cache` for `sw.js` and `index.html`.
- HTTPS is automatic.

### 3.2 Backend (EC2)

- **Instance:** `t4g.small` (2 vCPU burstable, 2 GB) recommended. `t4g.micro` (1 GB plus swap) is a cheaper option _(Decision D9)_.
- Amazon Linux 2023 arm64, 20 GB gp3, Docker, compose plugin, SSM agent. IMDSv2 required.
- `infrastructure/server/docker-compose.prod.yml`: `api` (image from GHCR, pinned by digest, read-only filesystem, no new privileges, 512 MB limit) plus `nginx` (`infrastructure/server/nginx/default.conf.template`). Restart policy `unless-stopped`. Container health check on `/api/v1/health`. Both log to CloudWatch through the `awslogs` driver.
- **TLS:** needs a DNS name pointing at the Elastic IP _(Decision D8)_. `bootstrap-tls.sh` issues the first certificate (certbot standalone); `renew-tls.sh` renews through Nginx's ACME webroot from cron twice a day.
- **Nginx:** reverse proxy to `api:4000`. For `/api/v1/ai/`: `proxy_buffering off; proxy_read_timeout 120s;`. Body limit 1 MB. Gzip for JSON.
- **Deploy:** `.github/workflows/deploy-api.yml` builds the arm64 image, pushes it to GHCR, assumes the deploy role through OIDC (`infrastructure/github-deploy.yml`) and sends an SSM Run Command carrying `infrastructure/server/`. `deploy.sh` writes `api.env` from SSM (`/fitcircle/prod/api/*`), pulls the image by digest, restarts, waits for the health check and rolls back to the previous digest on failure.
- **Recovery:** a CloudWatch alarm on `StatusCheckFailed_System` triggers the EC2 recover action.

### 3.3 Database

The CloudFormation template `infrastructure/dynamodb.yml` creates the 10 tables and GSI1 (on-demand, PITR on, deletion protection on, AWS-owned encryption key, retained if the stack is deleted). A unit test keeps its keys in step with `apps/api/src/database/tables.ts`.

### 3.4 Cognito

The template `infrastructure/cognito.yml` creates the user pool (email sign-in, verification, password policy, prevent user existence errors) and a public app client (SRP and refresh). It's deployed separately for dev and prod. Email uses Cognito's default sender (about 50 emails/day, enough for 10 users). SES is an upgrade path, not part of the MVP.

#### Deploying the dev pool (Phase 2), no CLI needed

1. Sign in to the AWS console for the **non-production** account, in the region you'll use (for example `ap-south-1`).
2. Go to CloudFormation, choose **Create stack → With new resources**, and upload `infrastructure/cognito.yml`.
3. Stack name `fitcircle-dev-cognito`, parameter `Environment = dev`, then create.
4. From the stack's **Outputs** tab, copy `UserPoolId` and `UserPoolClientId` into `apps/api/.env` (`COGNITO_*`) and `apps/web/.env` (`VITE_COGNITO_*`).

With the AWS CLI instead: `aws cloudformation deploy --template-file infrastructure/cognito.yml --stack-name fitcircle-dev-cognito --parameter-overrides Environment=dev --region ap-south-1`.

### 3.5 Monitoring

- CloudWatch Logs group `/fitcircle/prod/api` with 30-day retention.
- Metric filter on `level>=50` (error) with an alarm.
- Alarms on EC2 status check and CPU credit balance.
- Alarm notifications use an SNS email topic _(optional, free at this volume)_.
- An external uptime check is optional (not included).

### 3.6 Cost controls

- **AWS Budgets:** a monthly budget of USD 25 with alerts at 50%, 80% and 100% forecast. Created only with your approval because it changes billing settings.
- **OpenAI:** set a project monthly budget and usage alerts in the OpenAI dashboard.

## 4. Estimated monthly cost (ap-south-1, about 10 users)

> Estimates only. Verify in the AWS Pricing Calculator before provisioning. Free-tier and credit eligibility depend on your account and aren't assumed.

| Item                                                      | Estimate (USD/month)                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| EC2 t4g.micro on-demand (730 h) — chosen                  | ~4–7 (t4g.small ~8–13)                                                                              |
| Public IPv4 / Elastic IP (charged hourly)                 | ~3.6                                                                                                |
| EBS gp3 20 GB                                             | ~1.6–2                                                                                              |
| DynamoDB on-demand (reads, writes, storage < 1 GB) + PITR | < 1                                                                                                 |
| Cognito (well within the free MAU tier)                   | 0                                                                                                   |
| Amplify Hosting (builds plus serving a small SPA)         | < 1–2                                                                                               |
| CloudWatch Logs and alarms                                | < 1                                                                                                 |
| SSM Parameter Store standard, SNS email                   | 0                                                                                                   |
| Data transfer out (well under the free allowance)         | ~0                                                                                                  |
| GHCR (private images, within free package storage)        | 0                                                                                                   |
| **AWS total**                                             | **≈ 10–14 with t4g.micro** (≈ 15–20 with t4g.small)                                                 |
| Domain (optional, if you don't have one)                  | ~1 (≈ 10–15/year)                                                                                   |
| **OpenAI API (separate bill)**                            | Typically a few USD with a small model. Worst case ~10–20 with a small model. See AI_INTEGRATION §9 |

**Possible savings later:** a 1-year Savings Plan on EC2, or moving the API to Lambda (an architecture change, not proposed now).

## 5. CI/CD (GitHub Actions)

| Workflow         | Trigger                                                                 | Steps                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`         | PR and push                                                             | install → lint → typecheck → unit tests → integration tests (DynamoDB Local service container) → build web and api → `pnpm audit` → gitleaks |
| `e2e.yml`        | Manual or nightly                                                       | Playwright against a local stack, using the dev Cognito pool and a dedicated test account _(Decision D11)_                                   |
| `deploy-api.yml` | Push to `main` (after CI), manual approval through a GitHub Environment | build arm64 image → push to GHCR → OIDC → SSM deploy → health check                                                                          |
| Amplify          | Push to `main`                                                          | Amplify's built-in build and deploy                                                                                                          |

## 6. Provisioning runbook (Phase 8, after approval)

Files: `infrastructure/{budget,cognito,dynamodb,backend,github-deploy}.yml`, `infrastructure/server/*`, `.github/workflows/deploy-api.yml`, `amplify.yml`, `apps/web/customHttp.yml`. All templates pass `cfn-lint`. Console steps work without the AWS CLI (CloudFormation → Create stack → Upload a template file); CLI equivalents are shown.

1. **Approve** the cost estimate (§4) and give the API hostname (D8).
2. **Budget:** stack `fitcircle-budget` from `budget.yml` (`AlertEmail=<you>`).
3. **Cognito (prod):** stack `fitcircle-prod-cognito` from `cognito.yml` (`Environment=prod`). Note `UserPoolId` and `UserPoolClientId`.
4. **Tables:** stack `fitcircle-prod-dynamodb` from `dynamodb.yml` (`Environment=prod`).
5. **Server:** stack `fitcircle-prod-backend` from `backend.yml` (`ApiDomain=api.<domain>`, optional `AlarmEmail`; needs the IAM capability). Note `InstanceId` and `PublicIp`.
6. **DNS:** an A record for `api.<domain>` → `PublicIp`.
7. **Parameters** (Systems Manager → Parameter Store, region ap-south-1):

   | Name                                       | Type         | Value                                        |
   | ------------------------------------------ | ------------ | -------------------------------------------- |
   | `/fitcircle/prod/api/COGNITO_USER_POOL_ID` | String       | prod pool ID                                 |
   | `/fitcircle/prod/api/COGNITO_CLIENT_ID`    | String       | prod client ID                               |
   | `/fitcircle/prod/api/FRONTEND_URL`         | String       | Amplify URL (comma-separate a custom domain) |
   | `/fitcircle/prod/api/AI_PROVIDER`          | String       | `openai`                                     |
   | `/fitcircle/prod/api/OPENAI_MODEL`         | String       | e.g. `gpt-5.4-mini`                          |
   | `/fitcircle/prod/api/OPENAI_API_KEY`       | SecureString | OpenAI key (prod project, with a budget set) |
   | `/fitcircle/prod/deploy/GHCR_USER`         | String       | GitHub user that owns the token              |
   | `/fitcircle/prod/deploy/GHCR_TOKEN`        | SecureString | GitHub token with only `read:packages`       |

8. **GitHub deploy role:** stack `fitcircle-prod-github` from `github-deploy.yml` (`GitHubRepository=<owner/repo>`, `InstanceId`). In GitHub, create the Environment **`prod`** (add yourself as required reviewer) with variables `AWS_REGION=ap-south-1`, `API_INSTANCE_ID`, `API_DOMAIN`, `AWS_DEPLOY_ROLE_ARN`. Deploys stay off until you also set the **repository** variable `DEPLOY_ENABLED=true` (do this last, once steps 1–8 are done).
9. **TLS:** Session Manager → the instance → run the deploy workflow once (it ships the server files and stops with "No TLS certificate"), then `sudo /opt/fitcircle/bootstrap-tls.sh <email>`, then run the workflow again. Check `https://api.<domain>/api/v1/health`.
10. **Seed** (with approval): `sudo /opt/fitcircle/seed.sh` (idempotent; only system exercises).
11. **Frontend:** Amplify → host the repo, monorepo app root `apps/web` (uses `amplify.yml`), env vars `VITE_API_BASE_URL=https://api.<domain>/api/v1`, `VITE_AWS_REGION=ap-south-1`, `VITE_COGNITO_*` (prod). SPA rewrite as in §3.1. Replace `api.YOUR-DOMAIN` in `apps/web/customHttp.yml` first. Put the Amplify URL into `FRONTEND_URL` and redeploy the API.
12. **Smoke test:** register a test account on production, run the journey by hand, then delete the account from Profile.

CLI equivalent for a stack: `aws cloudformation deploy --region ap-south-1 --template-file infrastructure/backend.yml --stack-name fitcircle-prod-backend --capabilities CAPABILITY_IAM --parameter-overrides ApiDomain=api.example.com`.

**Rollback:** re-run the deploy workflow on an earlier commit, or on the instance `sudo /opt/fitcircle/deploy.sh <previous image@digest>` (the last good one is in `/opt/fitcircle/current.image`).
