#!/usr/bin/env bash
# Starts ExpenseFlow with one command (macOS, Linux): bash start.sh. Needs only Docker Desktop.
# The first time it creates .env with random passwords; later it does not change it (a new password would not open the database).
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker was not found. Install Docker Desktop: https://www.docker.com/products/docker-desktop/"
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Open Docker Desktop, wait until it starts and run this script again."
  exit 1
fi

if [ ! -f .env ]; then
  # SQL Server: capital, small letter, digit, symbol; JWT ≥ 32 bytes; demo: short but random.
  umask 177 # only the owner can read .env
  cat > .env <<EOF
SA_PASSWORD=Sa1-$(openssl rand -hex 12)
JWT_KEY=$(openssl rand -base64 48 | tr -d '\n')
DEMO_PASSWORD=Ef1-$(openssl rand -hex 4)
EOF
  echo "Created .env with new random passwords."
fi
# .env made by an older version has no key of the test bank: it is added, everything else stays
if ! grep -q '^BANK_KEY=' .env; then
  printf '\nBANK_KEY=%s\n' "$(openssl rand -hex 24)" >> .env
fi

echo "Building and starting the containers (the first time takes 5–10 minutes, images are downloaded)..."
docker compose up -d --build

echo "Waiting for the system to answer..."
for _ in $(seq 1 90); do
  if curl -fs http://localhost:8080/api/v1/health >/dev/null 2>&1; then
    DEMO=$(grep '^DEMO_PASSWORD=' .env | cut -d= -f2-)
    echo ""
    echo "ExpenseFlow is running: http://localhost:8080"
    echo "Sign in as paulius.jankauskas@logitera.lt (employee). The password of all accounts: $DEMO"
    echo "Other accounts are in README.md. To stop: docker compose stop"
    exit 0
  fi
  sleep 5
done

echo "The system did not answer in 7 minutes. Status: docker compose ps   Errors: docker compose logs api"
exit 1
