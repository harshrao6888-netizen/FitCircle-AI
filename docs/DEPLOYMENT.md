# FitCircle AI — Deployment and Infrastructure

Status: **Templates, server files and workflows are written and checked (Phase 8). Nothing has been provisioned.** No paid AWS resources, billing changes or production deployments happen without explicit approval.

Decisions: region **ap-southeast-2 (Sydney)**, the same as the dev Cognito pool, instance **t4g.micro** (D9), **one hostname for the app and the API: `fitcircle.harsh-yadav.in`** (D8), the **web app served by Nginx on the same EC2 instance** (ARCHITECTURE §7, decision 27), E2E with a **dedicated test account** (D11).

## 1. Environments

|          | Development                                                 | Production                                |
| -------- | ----------------------------------------------------------- | ----------------------------------------- |
| Frontend | Vite dev server `localhost:5173`                            | Nginx container on EC2 (same domain)      |
| Backend  | `pnpm dev` on `localhost:4000`                              | Docker on EC2 behind Nginx (HTTPS)        |
| Database | DynamoDB Local (docker-compose) with prefix `fitcircle-dev` | AWS DynamoDB with prefix `fitcircle-prod` |
| Auth     | **Dev Cognito user pool** (real AWS; free at this scale)    | Prod Cognito user pool                    |
| AI       | `AI_PROVIDER=mock` by default, or OpenAI with a dev key     | OpenAI with a prod key (SSM)              |
| Region   | `ap-southeast-2` (configurable)                             | `ap-southeast-2` (configurable)           |

## 2. Production architecture

```
GitHub ──(push main)── CI ──► Deploy workflow: build API + web images (arm64) ─► GHCR
                                   └─(OIDC) SSM Run Command ─► EC2 deploy.sh (pinned digests)

https://<app domain>  ──►  EC2 t4g.micro + 1 GB swap (Amazon Linux 2023 arm64), Elastic IP, SG 80/443
                            ├─ nginx container = web image (built app + stock nginx)
                            │    /          → the PWA (SPA fallback, CSP and security headers)
                            │    /api/      → api:4000 (limit_req; SSE unbuffered for /api/v1/ai/)
                            │    TLS: Let's Encrypt (certbot), HSTS
                            └─ api container (read-only, awslogs → CloudWatch, IAM instance role)
DynamoDB (10 tables, on-demand, PITR, deletion protection) · Cognito (prod pool)
SSM Parameter Store (/fitcircle/prod/*) · CloudWatch Logs + alarms · AWS Budgets
```

## 3. Components

### 3.1 Frontend (Nginx on the EC2 instance)

- `apps/web/Dockerfile` builds the app (`pnpm --filter @fitcircle/web build`) and copies `dist/` into `nginx:1.29-alpine`. The build stage runs on the CI runner's own platform; only the final stage is arm64. `apps/web/Dockerfile.dockerignore` keeps local `.env` files out of the build.
- **Build arguments** (public values, baked into the bundle): `VITE_API_BASE_URL=https://<app domain>/api/v1`, `VITE_AWS_REGION`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`. The deploy workflow passes them from the `prod` GitHub Environment.
- **Same origin:** the app and the API share one hostname, so there are no cross-origin requests from the browser; `deploy.sh` sets the API's `FRONTEND_URL` to `https://<app domain>`.
- **Headers and caching** (`infrastructure/server/nginx/`): CSP (`connect-src 'self'` plus Cognito in the region), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options` on every page and file; `no-cache` for `index.html`, `sw.js` and the manifest; one year `immutable` for `/assets/`; client-side routes fall back to `index.html`.

### 3.2 Backend (EC2)

- **Instance:** `t4g.micro` (1 GB plus 1 GB swap) _(Decision D9)_; `t4g.small` (2 GB) is a template option.
- Amazon Linux 2023 arm64, 20 GB gp3, Docker, compose plugin, SSM agent. IMDSv2 required.
- `infrastructure/server/docker-compose.prod.yml`: `api` (image from GHCR, pinned by digest, read-only filesystem, no new privileges, 512 MB limit) plus `nginx` (the web image, pinned by digest, configured from `infrastructure/server/nginx/*.template`). Restart policy `unless-stopped`. Container health check on `/api/v1/health`. Both log to CloudWatch through the `awslogs` driver.
- **TLS:** needs a DNS name pointing at the Elastic IP _(Decision D8)_. `bootstrap-tls.sh` issues the first certificate (certbot standalone); `renew-tls.sh` renews through Nginx's ACME webroot from cron twice a day.
- **Nginx:** serves the app and proxies `/api/` to `api:4000`. For `/api/v1/ai/`: `proxy_buffering off; proxy_read_timeout 120s;`. Body limit 1 MB. Gzip for JSON, JS, CSS and SVG.
- **Deploy:** `.github/workflows/deploy.yml` builds both arm64 images, pushes them to GHCR, assumes the deploy role through OIDC (`infrastructure/github-deploy.yml`) and sends an SSM Run Command carrying `infrastructure/server/`. `deploy.sh` writes `api.env` from SSM (`/fitcircle/prod/api/*`), pulls both images by digest, restarts, waits until the API is healthy and both `/` and `/api/v1/health` answer over HTTPS through Nginx, and rolls both back to the previous pair (`/opt/fitcircle/current.env`) on failure.
- **Recovery:** a CloudWatch alarm on `StatusCheckFailed_System` triggers the EC2 recover action.

### 3.3 Database

The CloudFormation template `infrastructure/dynamodb.yml` creates the 10 tables and GSI1 (on-demand, PITR on, deletion protection on, AWS-owned encryption key, retained if the stack is deleted). A unit test keeps its keys in step with `apps/api/src/database/tables.ts`.

### 3.4 Cognito

The template `infrastructure/cognito.yml` creates the user pool (email sign-in, verification, password policy, prevent user existence errors) and a public app client (SRP and refresh). It's deployed separately for dev and prod. Email uses Cognito's default sender (about 50 emails/day, enough for 10 users). SES is an upgrade path, not part of the MVP.

#### Deploying the dev pool (Phase 2), no CLI needed

1. Sign in to the AWS console for the **non-production** account, in the region you'll use (for example `ap-southeast-2`).
2. Go to CloudFormation, choose **Create stack → With new resources**, and upload `infrastructure/cognito.yml`.
3. Stack name `fitcircle-dev-cognito`, parameter `Environment = dev`, then create.
4. From the stack's **Outputs** tab, copy `UserPoolId` and `UserPoolClientId` into `apps/api/.env` (`COGNITO_*`) and `apps/web/.env` (`VITE_COGNITO_*`).

With the AWS CLI instead: `aws cloudformation deploy --template-file infrastructure/cognito.yml --stack-name fitcircle-dev-cognito --parameter-overrides Environment=dev --region ap-southeast-2`.

### 3.5 Monitoring

- CloudWatch Logs group `/fitcircle/prod/api` with 30-day retention.
- Metric filter on `level>=50` (error) with an alarm.
- Alarms on EC2 status check and CPU credit balance.
- Alarm notifications use an SNS email topic _(optional, free at this volume)_.
- An external uptime check is optional (not included).

### 3.6 Cost controls

- **AWS Budgets:** a monthly budget of USD 25 with alerts at 50%, 80% and 100% forecast. Created only with your approval because it changes billing settings.
- **OpenAI:** set a project monthly budget and usage alerts in the OpenAI dashboard.

## 4. Estimated monthly cost (ap-southeast-2 Sydney, about 10 users)

> Estimates only, from on-demand list prices. Verify in the AWS Pricing Calculator before provisioning. Free-tier and credit eligibility depend on your account and aren't assumed. Sydney costs a few dollars a month more than Mumbai, mostly for EC2.

| Item                                                      | Estimate (USD/month)                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| EC2 t4g.micro on-demand (730 h) — chosen                  | ~8 (t4g.small ~16)                                                                                  |
| Public IPv4 / Elastic IP (charged hourly)                 | ~3.6                                                                                                |
| EBS gp3 20 GB                                             | ~2                                                                                                  |
| DynamoDB on-demand (reads, writes, storage < 1 GB) + PITR | < 1                                                                                                 |
| Cognito (well within the free MAU tier)                   | 0                                                                                                   |
| CloudWatch Logs and alarms                                | < 1                                                                                                 |
| SSM Parameter Store standard, SNS email                   | 0                                                                                                   |
| Data transfer out (well under the free allowance)         | ~0                                                                                                  |
| GHCR (private images, within free package storage)        | 0                                                                                                   |
| **AWS total**                                             | **≈ 14–17 with t4g.micro** (≈ 22–25 with t4g.small); the web app adds nothing                       |
| Domain (optional, if you don't have one)                  | ~1 (≈ 10–15/year)                                                                                   |
| **OpenAI API (separate bill)**                            | Typically a few USD with a small model. Worst case ~10–20 with a small model. See AI_INTEGRATION §9 |

**Possible savings later:** a 1-year Savings Plan on EC2, or moving the API to Lambda (an architecture change, not proposed now).

## 5. CI/CD (GitHub Actions)

| Workflow     | Trigger                                                                                   | Steps                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`     | PR and push                                                                               | install → lint → typecheck → unit tests → integration tests (DynamoDB Local service container) → build web and api → `pnpm audit` → gitleaks |
| `e2e.yml`    | Manual or nightly, once the dev Cognito variables are set                                 | Playwright against a local stack, using the dev Cognito pool and a dedicated test account _(Decision D11)_                                   |
| `deploy.yml` | After CI passes on `main`, or manual; only with `DEPLOY_ENABLED=true`; approval in `prod` | build API and web arm64 images → push to GHCR → OIDC → SSM deploy → HTTPS check of `/` and `/api/v1/health`                                  |

## 6. Provisioning runbook (Phase 8, after approval)

Files: `infrastructure/{budget,cognito,dynamodb,backend,github-deploy}.yml`, `infrastructure/server/*`, `apps/web/Dockerfile`, `.github/workflows/deploy.yml`. All templates pass `cfn-lint`; the workflows pass `actionlint`. Console steps work without the AWS CLI (CloudFormation → Create stack → Upload a template file); CLI equivalents are shown. Use region **ap-southeast-2** for every AWS step.

1. **Approve** the cost estimate (§4). The app hostname is `fitcircle.harsh-yadav.in` (D8); `<app hostname>` below means this name.
2. **Budget:** stack `fitcircle-budget` from `budget.yml` (`AlertEmail=<you>`).
3. **Cognito (prod):** stack `fitcircle-prod-cognito` from `cognito.yml` (`Environment=prod`). Note `UserPoolId` and `UserPoolClientId`.
4. **Tables:** stack `fitcircle-prod-dynamodb` from `dynamodb.yml` (`Environment=prod`).
5. **Server:** stack `fitcircle-prod-backend` from `backend.yml` (`AppDomain=<app hostname>`, optional `AlarmEmail`; needs the IAM capability). Note `InstanceId` and `PublicIp`. Confirm the SNS email if you gave one.
6. **DNS:** an A record for the app hostname → `PublicIp` (if the DNS provider proxies traffic, such as Cloudflare, use DNS only).
7. **GHCR token:** a classic GitHub personal access token with only `read:packages`, so the instance can pull the private images.
8. **Parameters** (Systems Manager → Parameter Store, Standard tier):

   | Name                                       | Type         | Value                                        |
   | ------------------------------------------ | ------------ | -------------------------------------------- |
   | `/fitcircle/prod/api/COGNITO_USER_POOL_ID` | String       | prod pool ID                                 |
   | `/fitcircle/prod/api/COGNITO_CLIENT_ID`    | String       | prod client ID                               |
   | `/fitcircle/prod/api/AI_PROVIDER`          | String       | `openai`                                     |
   | `/fitcircle/prod/api/OPENAI_MODEL`         | String       | e.g. `gpt-5.4-mini`                          |
   | `/fitcircle/prod/api/OPENAI_API_KEY`       | SecureString | OpenAI key (prod project, with a budget set) |
   | `/fitcircle/prod/deploy/GHCR_USER`         | String       | GitHub user that owns the token              |
   | `/fitcircle/prod/deploy/GHCR_TOKEN`        | SecureString | the token from step 7                        |

   `FRONTEND_URL` is not a parameter: `deploy.sh` sets it to `https://<app hostname>`.

9. **GitHub deploy role:** stack `fitcircle-prod-github` from `github-deploy.yml` (`GitHubRepository=<owner/repo>`, `InstanceId`; `CreateOidcProvider=false` if IAM → Identity providers already lists `token.actions.githubusercontent.com`). Note `DeployRoleArn`.
10. **GitHub:** create the Environment **`prod`** (add yourself as required reviewer) with variables `AWS_REGION=ap-southeast-2`, `INSTANCE_ID`, `APP_DOMAIN`, `AWS_DEPLOY_ROLE_ARN`, `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID` (prod pool; public values). Deploys stay off until the **repository** variable `DEPLOY_ENABLED` is `true` (step 11).
11. **First deploy and TLS:** set the repository variable `DEPLOY_ENABLED=true` and run the **Deploy** workflow. It ships the server files and stops with "No TLS certificate" (expected). Then in Session Manager → the instance run `sudo /opt/fitcircle/bootstrap-tls.sh <email>`, and run the workflow again. Check `https://<app hostname>/` and `https://<app hostname>/api/v1/health`.
12. **Seed** (with approval): `sudo /opt/fitcircle/seed.sh` (idempotent; only system exercises).
13. **Smoke test:** on a phone, open `https://<app hostname>`, register a test account, run the journey by hand (onboarding, routine, workout, coach), install the PWA, then delete the account from Profile.

CLI equivalent for a stack: `aws cloudformation deploy --region ap-southeast-2 --template-file infrastructure/backend.yml --stack-name fitcircle-prod-backend --capabilities CAPABILITY_IAM --parameter-overrides AppDomain=fitcircle.harsh-yadav.in`.

**Rollback:** re-run the Deploy workflow on an earlier commit, or on the instance `sudo /opt/fitcircle/deploy.sh <previous api image@digest> <previous web image@digest>` (the last good pair is in `/opt/fitcircle/current.env`).
