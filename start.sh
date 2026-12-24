#!/usr/bin/env bash
# Starts ExpenseFlow with one command (macOS, Linux): bash start.sh. Needs only Docker Desktop.
# With made-up people to try it out. For your own company, empty: bash start.sh --company
# The first time it creates .env (.env.company) with random passwords; later it does not change it (a new password would not open the database).
set -euo pipefail
cd "$(dirname "$0")"

# The demo and the company have their own passwords, data and address, so both can run on one computer
COMPANY=false
ENV_FILE=.env
URL=http://localhost:8080
COMPOSE=(docker compose)
if [ "${1:-}" = "--company" ]; then
  COMPANY=true
  ENV_FILE=.env.company
  URL=http://localhost:8090
  COMPOSE=(docker compose -p expenseflow-company --env-file "$ENV_FILE" -f docker-compose.yml -f deploy/docker-compose.company.yml)
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker was not found. Install Docker Desktop: https://www.docker.com/products/docker-desktop/"
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Open Docker Desktop, wait until it starts and run this script again."
  exit 1
fi

if [ ! -f "$ENV_FILE" ]; then
  # Data of an earlier copy opens only with the password from its own .env: a new one would only make a person wait for nothing
  if $COMPANY; then PROJECT=expenseflow-company; else PROJECT=$(docker compose config --no-interpolate | sed -n 's/^name: //p'); fi
  if [ -n "$(docker volume ls -q --filter "name=^${PROJECT}_sqldata$")" ]; then
    echo "Docker still has the data of an earlier copy (${PROJECT}_sqldata), but $ENV_FILE with its password is gone. Nothing was changed."
    echo "Put that $ENV_FILE back into this folder."
    $COMPANY || echo "Or give this folder another name: the data is named after it, so a new system will start beside the old one."
    exit 1
  fi
  # SQL Server: capital, small letter, digit, symbol; JWT ≥ 32 bytes; demo: short but random.
  umask 177 # only the owner can read the file
  cat > "$ENV_FILE" <<EOF
SA_PASSWORD=Sa1-$(openssl rand -hex 12)
JWT_KEY=$(openssl rand -base64 48 | tr -d '\n')
EOF
  if $COMPANY; then # no demo people, no test bank and no test accounts
    printf 'DEMO_PASSWORD=\nBANK_KEY=\nIDENTITY_KEY=\nWEB_PORT=8090\nDB_PORT=1434\n' >> "$ENV_FILE"
  else
    printf 'DEMO_PASSWORD=Ef1-%s\n' "$(openssl rand -hex 4)" >> "$ENV_FILE"
  fi
  echo "Created $ENV_FILE with new random passwords."
fi
# Keys of the test bank and the test accounts. .env made by an older version has none: they are added, everything else stays
for KEY in BANK_KEY IDENTITY_KEY; do
  if ! grep -q "^$KEY=" "$ENV_FILE"; then
    printf '\n%s=%s\n' "$KEY" "$(openssl rand -hex 24)" >> "$ENV_FILE"
  fi
done
# Opened for the phones of this network (see .env.example): then "localhost" does not answer
BIND=$(sed -n 's/^WEB_BIND=\([^[:space:]]\{1,\}\).*/\1/p' "$ENV_FILE" | tail -1)
if [ -n "$BIND" ]; then URL=${URL/localhost/$BIND}; fi
# In a GitHub codespace every port has a web address of its own, and people come through those
SHOWN=$URL
if [ -n "${CODESPACE_NAME:-}" ] && ! $COMPANY; then
  port_url() { echo "https://$CODESPACE_NAME-$1.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"; }
  SITE_URL=$(port_url 8080); BANK_URL=$(port_url 8081); ACCOUNTS_URL=$(port_url 8082)
  export SITE_URL BANK_URL ACCOUNTS_URL
  SHOWN=$SITE_URL
fi

echo "Building and starting the containers (the first time takes 5–10 minutes, images are downloaded)..."
"${COMPOSE[@]}" up -d --build

echo "Waiting for the system to answer..."
for _ in $(seq 1 90); do
  if curl -fs "$URL/api/v1/health" >/dev/null 2>&1; then
    echo ""
    echo "ExpenseFlow is running: $SHOWN"
    if $COMPANY; then
      # The server prints the setup code when somebody asks whether the system is empty: only who sees this window can open it
      if curl -fs "$URL/api/v1/setup" | grep -q '"isNeeded":true'; then
        CODE=$("${COMPOSE[@]}" logs --no-log-prefix api | grep -oE 'Setup code: [A-Z0-9-]{9}' | tail -1 | cut -d' ' -f3)
        echo "The setup code: $CODE. Enter your company here: $URL/setup#code=$CODE"
      fi
      echo "To stop: docker compose -p expenseflow-company stop. How to put it on a server for everybody: deploy/README.md"
      exit 0
    fi
    DEMO=$(grep '^DEMO_PASSWORD=' "$ENV_FILE" | cut -d= -f2-)
    echo "Sign in as paulius.jankauskas@logitera.lt (employee). The password of all accounts: $DEMO"
    echo "Other accounts are in README.md. To stop: docker compose stop"
    exit 0
  fi
  sleep 5
done

echo "The system did not answer in 7 minutes. Status: ${COMPOSE[*]} ps   Errors: ${COMPOSE[*]} logs api"
exit 1
