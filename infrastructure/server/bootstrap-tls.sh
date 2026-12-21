#!/usr/bin/env bash
# First certificate for APP_DOMAIN (once, after DNS points at the Elastic IP).
#   bootstrap-tls.sh you@example.com
set -euo pipefail
cd /opt/fitcircle
# shellcheck disable=SC1091
source instance.env
export AWS_REGION LOG_GROUP APP_DOMAIN
# No release is running yet: compose only needs the image names to be set.
export API_IMAGE=unused WEB_IMAGE=unused
EMAIL="${1:?Usage: bootstrap-tls.sh <email for certificate expiry notices>}"
# certbot answers the challenge itself on port 80, so nginx must not be running.
docker compose stop nginx 2>/dev/null || true
docker compose run --rm -p 80:80 certbot certonly --standalone \
  -d "$APP_DOMAIN" -m "$EMAIL" --agree-tos --no-eff-email -n
echo "Certificate issued for $APP_DOMAIN. Now run the deploy workflow."
