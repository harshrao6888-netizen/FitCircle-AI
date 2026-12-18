# FitCircle AI — Deployment and Infrastructure

Status: **Draft for approval (Phase 0). Nothing has been provisioned.** No paid AWS resources, billing changes or production deployments will happen without explicit approval.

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
EC2 t4g.small (Amazon Linux 2023, arm64), Elastic IP, SG: 80/443 only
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
- `infrastructure/docker-compose.prod.yml`: `api` (image from GHCR, pinned by digest) plus `nginx`. Restart policy `unless-stopped`. Container health check on `/api/v1/health`.
- **TLS:** needs a DNS name pointing at the Elastic IP _(Decision D8)_. certbot handles issuance and auto-renewal.
- **Nginx:** reverse proxy to `api:4000`. For `/api/v1/ai/`: `proxy_buffering off; proxy_read_timeout 120s;`. Body limit 1 MB. Gzip for JSON.
- **Deploy:** a GitHub Actions job assumes an AWS role through OIDC and sends an SSM Run Command. The instance pulls the new image digest, reads secrets from SSM, restarts with `docker compose up -d`, then checks health. It rolls back to the previous digest on failure.
- **Recovery:** a CloudWatch alarm on `StatusCheckFailed_System` triggers the EC2 recover action.

### 3.3 Database

The CloudFormation template `infrastructure/dynamodb.yml` creates the 10 tables and GSI1 (on-demand, PITR on, deletion protection on, AWS-owned encryption key).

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
| EC2 t4g.small on-demand (730 h)                           | ~8–13 (t4g.micro ~4–7)                                                                              |
| Public IPv4 / Elastic IP (charged hourly)                 | ~3.6                                                                                                |
| EBS gp3 20 GB                                             | ~1.6–2                                                                                              |
| DynamoDB on-demand (reads, writes, storage < 1 GB) + PITR | < 1                                                                                                 |
| Cognito (well within the free MAU tier)                   | 0                                                                                                   |
| Amplify Hosting (builds plus serving a small SPA)         | < 1–2                                                                                               |
| CloudWatch Logs and alarms                                | < 1                                                                                                 |
| SSM Parameter Store standard, SNS email                   | 0                                                                                                   |
| Data transfer out (well under the free allowance)         | ~0                                                                                                  |
| GHCR (private images, within free package storage)        | 0                                                                                                   |
| **AWS total**                                             | **≈ 15–20** (≈ 10–14 with t4g.micro)                                                                |
| Domain (optional, if you don't have one)                  | ~1 (≈ 10–15/year)                                                                                   |
| **OpenAI API (separate bill)**                            | Typically a few USD with a small model. Worst case ~10–20 with a small model. See AI_INTEGRATION §9 |

**Possible savings later:** a 1-year Savings Plan on EC2, or moving the API to Lambda (an architecture change, not proposed now).

## 5. CI/CD (GitHub Actions)

| Workflow         | Trigger                                                                 | Steps                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`         | PR and push                                                             | install → lint → typecheck → unit tests → integration tests (DynamoDB Local service container) → build web and api → `pnpm audit` → gitleaks |
| `e2e.yml`        | Manual or nightly                                                       | Playwright against a local stack, using the dev Cognito pool _(Decision D11)_                                                                |
| `deploy-api.yml` | Push to `main` (after CI), manual approval through a GitHub Environment | build arm64 image → push to GHCR → OIDC → SSM deploy → health check                                                                          |
| Amplify          | Push to `main`                                                          | Amplify's built-in build and deploy                                                                                                          |

## 6. Provisioning runbook (Phase 8, after approval)

1. Approve the cost estimate and decisions D8–D10.
2. Create the AWS Budget and alerts.
3. Deploy `cognito.yml` (prod) and `dynamodb.yml` (prod).
4. Create the IAM roles: EC2 instance role and GitHub OIDC deploy role.
5. Put `OPENAI_API_KEY` in SSM `/fitcircle/prod/OPENAI_API_KEY` (SecureString).
6. Launch EC2, attach the Elastic IP and role, create the security group (80/443), install Docker and the compose plugin.
7. Point DNS at the Elastic IP, then install Nginx config and certbot.
8. Run the deploy workflow, verify `/health`, then seed system exercises (`pnpm db:seed --env prod`, with approval).
9. Connect Amplify, set env vars, rewrites and headers, then set `FRONTEND_URL` on the API.
10. Smoke-test the E2E journey on production with a test account, then delete the test account.
