#!/usr/bin/env bash
# Renew certificates through nginx's ACME webroot (cron, twice a day; no-op until due).
set -euo pipefail
cd /opt/fitcircle
# shellcheck disable=SC1091
source instance.env
export AWS_REGION LOG_GROUP API_DOMAIN
API_IMAGE="$(cat current.image)"
export API_IMAGE
docker compose run --rm certbot renew --webroot -w /var/www/certbot --quiet
docker compose exec -T nginx nginx -s reload
