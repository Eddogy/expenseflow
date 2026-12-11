#!/usr/bin/env bash
# ExpenseFlow paleidimas viena komanda (macOS, Linux): bash paleisk.sh. Reikia tik Docker Desktop.
# Pirmą kartą sukuria .env su atsitiktiniais slaptažodžiais; vėliau jo nekeičia (naujas slaptažodis nebeatrakintų DB).
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1; then
  echo "Nerastas Docker. Įdiekite Docker Desktop: https://www.docker.com/products/docker-desktop/"
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker neįjungtas. Atidarykite Docker Desktop, palaukite, kol jis pasileis, ir paleiskite skriptą dar kartą."
  exit 1
fi

if [ ! -f .env ]; then
  # SQL Server: didžioji, mažoji, skaičius, simbolis; JWT ≥ 32 baitai; demo – trumpas, bet atsitiktinis.
  umask 177 # .env gali skaityti tik savininkas
  cat > .env <<EOF
SA_PASSWORD=Sa1-$(openssl rand -hex 12)
JWT_KEY=$(openssl rand -base64 48 | tr -d '\n')
DEMO_PASSWORD=Ef1-$(openssl rand -hex 4)
EOF
  echo "Sukurtas .env su naujais atsitiktiniais slaptažodžiais."
fi

echo "Kuriami ir paleidžiami konteineriai (pirmą kartą – 5–10 min., nes atsisiunčiami atvaizdai)..."
docker compose up -d --build

echo "Laukiama, kol sistema atsakys..."
for _ in $(seq 1 90); do
  if curl -fs http://localhost:8080/api/v1/health >/dev/null 2>&1; then
    DEMO=$(grep '^DEMO_PASSWORD=' .env | cut -d= -f2-)
    echo ""
    echo "ExpenseFlow veikia: http://localhost:8080"
    echo "Prisijungimas, pvz.: paulius.jankauskas@expenseflow.lt (darbuotojas), slaptažodis visoms paskyroms: $DEMO"
    echo "Kitos paskyros – README.md. Sustabdyti: docker compose stop"
    exit 0
  fi
  sleep 5
done

echo "Sistema per 7 min. neatsakė. Būseną rodo: docker compose ps   Klaidas: docker compose logs api"
exit 1
