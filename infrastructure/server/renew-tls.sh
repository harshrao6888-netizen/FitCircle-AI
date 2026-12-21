#!/usr/bin/env bash
# Renew certificates through nginx's ACME webroot (cron, twice a day; no-op until due).
set -euo pipefail
cd /opt/fitcircle
[[ -f current.env ]] || exit 0 # nothing deployed yet
# shellcheck disable=SC1091
source instance.env
# shellcheck disable=SC1091
source current.env
export AWS_REGION LOG_GROUP APP_DOMAIN API_IMAGE WEB_IMAGE
docker compose run --rm certbot renew --webroot -w /var/www/certbot --quiet
docker compose exec -T nginx nginx -s reload
