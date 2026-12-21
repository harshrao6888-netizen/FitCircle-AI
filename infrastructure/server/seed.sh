#!/usr/bin/env bash
# One-off, with approval: upsert the system exercise catalogue into the production tables.
# Idempotent (overwrites only SYSTEM exercises; never touches user data).
set -euo pipefail
cd /opt/fitcircle
# shellcheck disable=SC1091
source instance.env
# shellcheck disable=SC1091
source current.env # the deployed API image has the seed script
export AWS_REGION LOG_GROUP APP_DOMAIN API_IMAGE WEB_IMAGE
docker compose run --rm --no-deps api node dist/database/scripts/seed.js --allow-aws --confirm-production
