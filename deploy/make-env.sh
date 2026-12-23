#!/usr/bin/env bash
# Creates the server's .env with random secrets: bash deploy/make-env.sh <domain>
# Only the demo password is shown on the screen; the secrets are not sent anywhere.
# If .env exists, nothing changes (a new SA password would not open the existing database).
set -euo pipefail

DOMAIN="${1:?Give the domain, for example: bash deploy/make-env.sh expenses.example.com}"
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo ".env already exists, nothing was changed."
  exit 1
fi

# Meets the password rules of SQL Server and Identity (capital and small letter, digit, symbol)
SA="Sa1-$(openssl rand -hex 12)"
JWT="$(openssl rand -base64 48 | tr -d '\n')"
DEMO="Ef1-$(openssl rand -hex 4)"

umask 177 # only the owner can read the file (chmod 600)
cat > .env <<EOF
SA_PASSWORD=$SA
JWT_KEY=$JWT
DEMO_PASSWORD=$DEMO
DOMAIN=$DOMAIN
COMPOSE_FILE=docker-compose.yml:deploy/docker-compose.prod.yml
EOF

echo ".env created (only the owner can read it)."
echo "The password of the demo accounts (write it down, it is not shown again): $DEMO"
