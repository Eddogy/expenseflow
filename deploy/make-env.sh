#!/usr/bin/env bash
# Sukuria serverio .env su atsitiktinėmis paslaptimis: bash deploy/make-env.sh <domenas>
# Ekrane rodomas tik demo slaptažodis; paslaptys niekur nesiunčiamos.
# Jei .env jau yra – nieko nekeičia (naujas SA slaptažodis nebeatrakintų esamos DB).
set -euo pipefail

DOMAIN="${1:?Nurodykite domeną, pvz.: bash deploy/make-env.sh expenseflow-edgaras.belgiumcentral.cloudapp.azure.com}"
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo ".env jau yra – nieko nekeičiu."
  exit 1
fi

# Atitinka SQL Server ir Identity slaptažodžių taisykles (didžioji, mažoji, skaičius, simbolis)
SA="Sa1-$(openssl rand -hex 12)"
JWT="$(openssl rand -base64 48 | tr -d '\n')"
DEMO="Ef1-$(openssl rand -hex 4)"

umask 177 # failą gali skaityti tik savininkas (chmod 600)
cat > .env <<EOF
SA_PASSWORD=$SA
JWT_KEY=$JWT
DEMO_PASSWORD=$DEMO
DOMAIN=$DOMAIN
COMPOSE_FILE=docker-compose.yml:deploy/docker-compose.prod.yml
EOF

echo ".env sukurtas (teisės 600)."
echo "Testinių paskyrų slaptažodis (užsirašyk, pasakysi dėstytojams): $DEMO"
