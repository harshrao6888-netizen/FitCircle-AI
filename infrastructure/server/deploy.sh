#!/usr/bin/env bash
# Deploy the API and web images on the instance (run by the deploy workflow through SSM Run Command).
#   deploy.sh ghcr.io/<owner>/fitcircle-api@sha256:<digest> ghcr.io/<owner>/fitcircle-web@sha256:<digest>
# Writes api.env from SSM Parameter Store, starts both images, checks the site and the API over
# HTTPS and rolls both back to the previous pair if either check fails.
set -euo pipefail
cd /opt/fitcircle
# shellcheck disable=SC1091
source instance.env # ENVIRONMENT, AWS_REGION, APP_DOMAIN, LOG_GROUP (written by user data)
export AWS_REGION LOG_GROUP APP_DOMAIN

DIGEST_REF='^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$'
NEW_API="${1:-}"
NEW_WEB="${2:-}"
if [[ ! "$NEW_API" =~ $DIGEST_REF || ! "$NEW_WEB" =~ $DIGEST_REF ]]; then
  echo "Usage: deploy.sh <api image@sha256:…> <web image@sha256:…> (images are pinned by digest)" >&2
  exit 2
fi

param() {
  aws ssm get-parameter --region "$AWS_REGION" --with-decryption \
    --name "/fitcircle/$ENVIRONMENT/$1" --query Parameter.Value --output text
}

# 1. Configuration and secrets: every parameter under /fitcircle/<env>/api/ becomes NAME=value.
#    The app and the API share one origin, so FRONTEND_URL is always the app's own address.
umask 077
{
  echo "NODE_ENV=production"
  echo "PORT=4000"
  echo "AWS_REGION=$AWS_REGION"
  echo "DYNAMODB_TABLE_PREFIX=fitcircle-$ENVIRONMENT"
  echo "TRUST_PROXY=1"
  echo "APP_VERSION=${NEW_API##*@sha256:}"
  aws ssm get-parameters-by-path --region "$AWS_REGION" --with-decryption --recursive \
    --path "/fitcircle/$ENVIRONMENT/api/" --query 'Parameters[].[Name,Value]' --output text |
    while IFS=$'\t' read -r name value; do
      [[ "${name##*/}" == FRONTEND_URL ]] || echo "${name##*/}=$value"
    done
  echo "FRONTEND_URL=https://$APP_DOMAIN"
} > api.env.new
mv api.env.new api.env

# 2. Pull the images (a read-only GHCR token is kept in SSM, outside the api/ path).
param deploy/GHCR_TOKEN | docker login ghcr.io -u "$(param deploy/GHCR_USER)" --password-stdin >/dev/null
PREVIOUS_API=""
PREVIOUS_WEB=""
if [[ -f current.env ]]; then
  # shellcheck disable=SC1091
  PREVIOUS_API="$(source current.env && echo "$API_IMAGE")"
  # shellcheck disable=SC1091
  PREVIOUS_WEB="$(source current.env && echo "$WEB_IMAGE")"
fi
export API_IMAGE="$NEW_API" WEB_IMAGE="$NEW_WEB"
docker compose pull api nginx

if [[ ! -d "$(docker volume inspect fitcircle_letsencrypt --format '{{.Mountpoint}}' 2>/dev/null)/live/$APP_DOMAIN" ]]; then
  echo "No TLS certificate for $APP_DOMAIN yet: run /opt/fitcircle/bootstrap-tls.sh <email> first." >&2
  exit 3
fi

# 3. Start, then wait for the API container's health check and for both to answer over HTTPS
#    through nginx (the same path users take, with the real certificate).
healthy() {
  local id status
  for _ in $(seq 1 40); do
    id="$(docker compose ps -q api)"
    status="$(docker inspect --format '{{.State.Health.Status}}' "$id" 2>/dev/null || echo starting)"
    if [[ "$status" == healthy ]] &&
      curl -fsS -o /dev/null --resolve "$APP_DOMAIN:443:127.0.0.1" "https://$APP_DOMAIN/" &&
      curl -fsS -o /dev/null --resolve "$APP_DOMAIN:443:127.0.0.1" "https://$APP_DOMAIN/api/v1/health"; then
      return 0
    fi
    sleep 3
  done
  return 1
}

docker compose up -d --remove-orphans api nginx
if healthy; then
  printf 'API_IMAGE=%s\nWEB_IMAGE=%s\n' "$NEW_API" "$NEW_WEB" > current.env
  docker image prune -f >/dev/null
  echo "Deployed $NEW_API and $NEW_WEB"
  exit 0
fi

echo "The new release is not healthy; recent logs are in CloudWatch ($LOG_GROUP)." >&2
if [[ -n "$PREVIOUS_API" && -n "$PREVIOUS_WEB" ]]; then
  echo "Rolling back to $PREVIOUS_API and $PREVIOUS_WEB" >&2
  export API_IMAGE="$PREVIOUS_API" WEB_IMAGE="$PREVIOUS_WEB"
  docker compose up -d api nginx
  healthy && echo "Rolled back" >&2
fi
exit 1
