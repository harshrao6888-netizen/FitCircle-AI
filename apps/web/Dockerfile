# syntax=docker/dockerfile:1
# The web app served by Nginx (decision 27). Build from the repository root:
#   docker build -f apps/web/Dockerfile \
#     --build-arg VITE_API_BASE_URL=https://app.example.com/api/v1 --build-arg VITE_AWS_REGION=ap-southeast-2 \
#     --build-arg VITE_COGNITO_USER_POOL_ID=… --build-arg VITE_COGNITO_CLIENT_ID=… -t fitcircle-web .
# The VITE_* values are public and baked into the bundle. Nginx config is not in the image:
# it comes from infrastructure/server/nginx (mounted by docker-compose.prod.yml).

# The static build is platform-independent, so it runs natively; only the final stage is arm64.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @fitcircle/web...
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG VITE_API_BASE_URL
ARG VITE_AWS_REGION
ARG VITE_COGNITO_USER_POOL_ID
ARG VITE_COGNITO_CLIENT_ID
RUN for v in VITE_API_BASE_URL VITE_AWS_REGION VITE_COGNITO_USER_POOL_ID VITE_COGNITO_CLIENT_ID; do \
      eval "test -n \"\$$v\"" || { echo "Build argument $v is required" >&2; exit 1; }; \
    done \
 && pnpm --filter @fitcircle/web build

FROM nginx:1.29-alpine
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
