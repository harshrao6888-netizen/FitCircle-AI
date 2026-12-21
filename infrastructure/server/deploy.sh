#!/usr/bin/env bash
# Deploy an API image on the instance (run by the deploy workflow through SSM Run Command).
#   deploy.sh ghcr.io/<owner>/fitcircle-api@sha256:<digest>
# Writes api.env from SSM Parameter Store, starts the new image, waits for its health check
# and rolls back to the previous image if it doesn't become healthy.
set -euo pipefail
cd /opt/fitcircle
# shellcheck disable=SC1091
source instance.env # ENVIRONMENT, AWS_REGION, API_DOMAIN, LOG_GROUP (written by user data)
export AWS_REGION LOG_GROUP API_DOMAIN

IMAGE="${1:-}"
if [[ ! "$IMAGE" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
  echo "Usage: deploy.sh ghcr.io/<owner>/<name>@sha256:<digest> (images are pinned by digest)" >&2
  exit 2
fi

param() {
  aws ssm get-parameter --region "$AWS_REGION" --with-decryption \
    --name "/fitcircle/$ENVIRONMENT/$1" --query Parameter.Value --output text
}

# 1. Configuration and secrets: every parameter under /fitcircle/<env>/api/ becomes NAME=value.
umask 077
{
  echo "NODE_ENV=production"
  echo "PORT=4000"
  echo "AWS_REGION=$AWS_REGION"
  echo "DYNAMODB_TABLE_PREFIX=fitcircle-$ENVIRONMENT"
  echo "TRUST_PROXY=1"
  echo "APP_VERSION=${IMAGE##*@sha256:}"
  aws ssm get-parameters-by-path --region "$AWS_REGION" --with-decryption --recursive \
    --path "/fitcircle/$ENVIRONMENT/api/" --query 'Parameters[].[Name,Value]' --output text |
    while IFS=$'\t' read -r name value; do echo "${name##*/}=$value"; done
} > api.env.new
mv api.env.new api.env

# 2. Pull the image (a read-only GHCR token is kept in SSM, outside the api/ path).
param deploy/GHCR_TOKEN | docker login ghcr.io -u "$(param deploy/GHCR_USER)" --password-stdin >/dev/null
PREVIOUS="$(cat current.image 2>/dev/null || true)"
export API_IMAGE="$IMAGE"
docker compose pull api

if [[ ! -d "$(docker volume inspect fitcircle_letsencrypt --format '{{.Mountpoint}}' 2>/dev/null)/live/$API_DOMAIN" ]]; then
  echo "No TLS certificate for $API_DOMAIN yet: run /opt/fitcircle/bootstrap-tls.sh <email> first." >&2
  exit 3
fi

# 3. Start and wait for the container health check (GET /api/v1/health).
wait_healthy() {
  local id status
  for _ in $(seq 1 40); do
    id="$(docker compose ps -q api)"
    status="$(docker inspect --format '{{.State.Health.Status}}' "$id" 2>/dev/null || echo starting)"
    [[ "$status" == healthy ]] && return 0
    sleep 3
  done
  return 1
}

docker compose up -d --remove-orphans api nginx
if wait_healthy; then
  echo "$IMAGE" > current.image
  docker image prune -f >/dev/null
  echo "Deployed $IMAGE"
  exit 0
fi

echo "New image is not healthy; recent logs are in CloudWatch ($LOG_GROUP)." >&2
if [[ -n "$PREVIOUS" ]]; then
  echo "Rolling back to $PREVIOUS" >&2
  export API_IMAGE="$PREVIOUS"
  docker compose up -d api
  wait_healthy && echo "Rolled back to $PREVIOUS" >&2
fi
exit 1
