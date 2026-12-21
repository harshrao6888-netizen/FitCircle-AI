#!/usr/bin/env bash
# One-off, with approval: upsert the system exercise catalogue into the production tables.
# Idempotent (overwrites only SYSTEM exercises; never touches user data).
set -euo pipefail
cd /opt/fitcircle
# shellcheck disable=SC1091
source instance.env
export AWS_REGION LOG_GROUP API_DOMAIN
API_IMAGE="$(cat current.image)"
export API_IMAGE
docker compose run --rm --no-deps api node dist/database/scripts/seed.js --allow-aws --confirm-production
