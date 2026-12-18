# FitCircle AI — Security and Privacy

Status: **Draft for approval (Phase 0)**

## 1. Assets and threats

| Asset                                                                       | Threats                                                                      |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| User accounts                                                               | Credential stuffing, token theft, session fixation                           |
| Fitness and health-adjacent data (weight, measurements, workouts, AI chats) | Cross-user access (IDOR), leakage to logs or the AI provider, over-retention |
| OpenAI API key and AWS access                                               | Key leakage, billing abuse, over-privileged IAM                              |
| Availability and cost                                                       | Abuse of AI endpoints, request floods                                        |

## 2. Controls

### 2.1 Authentication

- Amazon Cognito user pool: email as username, required verification, password policy of ≥ 8 characters with upper, lower and number.
- App client: **no client secret** (public SPA client). Flows: `USER_SRP_AUTH` and `REFRESH_TOKEN_AUTH` only. **Prevent user existence errors** is enabled.
- Token lifetimes: access and ID 60 min, refresh 30 days (configurable). Logout calls `signOut()`. "Sign out everywhere" uses global sign-out.
- The backend uses `aws-jwt-verify` `CognitoJwtVerifier` with `tokenUse: 'access'` and `clientId` set to our client. It checks the signature (JWKS, cached), `iss`, `exp` and `token_use`. Invalid tokens get 401 with no detail leakage.
- Optional MFA (TOTP) can be enabled later without code changes to the API.

### 2.2 Authorization and data isolation

- `userId` comes **only** from `req.auth.userId` (the verified `sub`). Request bodies with `userId` are rejected by Zod (`.strict()` schemas).
- Every repository method takes `userId` and builds the partition key from it. Code review and tests enforce this.
- System exercises are read-only. Writes to `sys_*` IDs return 403.
- AI messages: the conversation's ownership is checked against `(userId, conversationId)` before any message read or write.
- Resources that are missing or not owned both return **404** to avoid ID enumeration. Unknown `/api/v1` routes return **401** to unauthenticated callers, so they can't discover which routes exist.
- Pagination cursors are validated against the authenticated partition.

### 2.3 Input validation and output safety

- Zod `.strict()` schemas on body, params and query. Numeric ranges and string lengths are bounded (see DATABASE §6).
- JSON body limit of 100 KB.
- React escapes output. AI markdown is rendered with a sanitizing renderer (`react-markdown` without raw HTML).

### 2.4 Transport and headers

- HTTPS only in production (Let's Encrypt on Nginx, HSTS). HTTP redirects to HTTPS.
- `helmet` defaults, plus a strict **CSP** on the frontend through Amplify custom headers: `default-src 'self'`, `connect-src` limited to the API origin and Cognito endpoints, no inline scripts.
- CORS allowlist is `FRONTEND_URL` (plus localhost in development), with the Authorization header allowed and no credentials mode needed.

### 2.5 Token storage _(Decision D3)_

Amplify Auth keeps tokens in `localStorage` by default, which is readable by any script that runs because of an XSS bug. Mitigations: strict CSP, no `dangerouslySetInnerHTML`, minimal third-party scripts, short access-token lifetime and dependency auditing. The alternative (a backend-for-frontend with httpOnly cookies) adds an auth proxy and CSRF handling. It isn't recommended for the MVP but is a documented upgrade path.

### 2.6 Rate limiting

| Scope                  | Limit                                    |
| ---------------------- | ---------------------------------------- |
| Global per IP          | 300 requests / 15 min                    |
| Per authenticated user | 600 requests / 15 min                    |
| AI messages            | 5/min burst, 20/day (DynamoDB-backed)    |
| Nginx                  | `limit_req` as a coarse front-line limit |

### 2.7 Logging

- pino JSON logs to stdout, then the Docker `awslogs` driver, then CloudWatch Logs (30-day retention).
- **Redacted:** `authorization`, cookies, any `*token*` fields, `password`, AI message `content`, workout and progress `notes`.
- Logged: request ID, user ID (opaque Cognito sub), route, status, latency, error code.
- Production errors return generic messages with the request ID. Stack traces go to logs only.

### 2.8 Secrets and IAM

- No secrets in the repo. `.env*` is git-ignored except `.env.example` (placeholders). `gitleaks` runs in CI.
- **Backend secrets:** `OPENAI_API_KEY` in SSM Parameter Store as a SecureString (standard tier, no charge), read by the instance role at container start.
- The **frontend env** contains only public identifiers (API URL, region, pool ID, client ID).
- **EC2 instance role (least privilege):**
  - `dynamodb:GetItem, PutItem, UpdateItem, DeleteItem, Query, BatchWriteItem, TransactWriteItems, ConditionCheckItem` on `arn:…:table/fitcircle-prod-*` and its `/index/*`
  - `ssm:GetParameter(s)` on `arn:…:parameter/fitcircle/prod/*` and `kms:Decrypt` (AWS-managed SSM key)
  - CloudWatch Logs `CreateLogStream, PutLogEvents` on the app log group
  - `AmazonSSMManagedInstanceCore` (for SSM Session Manager and Run Command; no SSH)
- **CI deploy role:** GitHub OIDC federation (no long-lived keys), limited to `ssm:SendCommand` on the instance and its deploy document.
- Security group: inbound 80 and 443 only. **Port 22 closed** (access through SSM Session Manager).

### 2.9 Privacy

- PII kept to a minimum: name, birth year, optional gender and body metrics. No email or phone in DynamoDB.
- AI data sharing is opt-in (see AI_INTEGRATION §7). The OpenAI Responses API is called with `store: false`. Only the minimum context is sent.
- Account deletion removes every item across all 10 tables, then the Cognito user. The Cognito step uses `DeleteUser`, authorised by the user's own access token, so the backend needs no Cognito IAM permission. It is idempotent and can resume after a partial failure. Users can delete individual conversations.
- Backups: PITR keeps deleted data recoverable for up to 35 days. This is disclosed in the privacy note shown at registration.
- The app is not a medical device. A disclaimer appears in onboarding and the AI coach.

## 3. Dependency and code security

- `pnpm audit --prod` in CI (fails on high or critical) plus GitHub Dependabot.
- ESLint security rules. No `eval`. TypeScript `strict`.
- The Docker image runs as the non-root `node` user on a minimal base image, with a multi-stage build so dev dependencies are not shipped.
- A security review checklist runs before deployment (Phase 8).

## 4. Security test plan

| Test                                                                                                                   | Type                              |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| User B cannot GET, PATCH, DELETE or complete user A's workouts, routines, progress, exercises or records (expects 404) | Integration                       |
| User B cannot read, post to or delete A's AI conversation                                                              | Integration                       |
| Missing, malformed, expired, wrong-issuer, wrong-client and ID-token (not access) tokens are rejected with 401         | Integration (locally signed JWKS) |
| A `userId` injected in a body is rejected; a cursor from another user is rejected                                      | Integration                       |
| Duplicate `complete` calls create one history set and one set of PRs                                                   | Integration                       |
| Invalid input gets 400 with no stack trace                                                                             | Integration                       |
| AI daily limit gives 429 on message 21; burst limit gives 429                                                          | Integration                       |
| CORS rejects unknown origins                                                                                           | Integration                       |
