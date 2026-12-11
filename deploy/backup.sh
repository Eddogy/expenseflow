#!/usr/bin/env bash
# Atsarginė kopija: DB (SQL Server BACKUP) + čekių failai → vienas .tar.gz kataloge ~/expenseflow-backups.
# Paleidimas: bash ~/ExpenseFlow/deploy/backup.sh (kas naktį – per cron, žr. deploy/README.md). Duomenų nekeičia.
# Senesnės nei 14 d. kopijos šalinamos (tik expenseflow-*.tar.gz; poaplankiai neliečiami).
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-$HOME/expenseflow-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Iš projekto šaknies – kad docker compose rastų .env
cd "$(dirname "$0")/.."
mkdir -p "$BACKUP_ROOT"
chmod 700 "$BACKUP_ROOT" # kopijose – asmens duomenys (vardai, čekiai): skaityti gali tik savininkas

# 1. DB kopija konteineryje: sa slaptažodį ima pats konteineris, skriptui jo žinoti nereikia.
docker compose exec -T db mkdir -p /var/opt/mssql/backup
docker compose exec -T db sh -c '/opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD"' <<'SQL'
BACKUP DATABASE [ExpenseFlowDb]
  TO DISK = N'/var/opt/mssql/backup/ExpenseFlowDb.bak'
  WITH INIT, CHECKSUM;
GO
SQL
docker compose cp db:/var/opt/mssql/backup/ExpenseFlowDb.bak "$WORK/ExpenseFlowDb.bak"

# 2. Čekių failai. Duomenų apsaugos raktai nekopijuojami: jų netekus tik reikia prisijungti iš naujo.
docker compose cp api:/app/data/receipts "$WORK/receipts"

# 3. Viskas – viename archyve; senos kopijos šalinamos
tar -czf "$BACKUP_ROOT/expenseflow-$STAMP.tar.gz" -C "$WORK" .
find "$BACKUP_ROOT" -maxdepth 1 -name 'expenseflow-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "Atsarginė kopija: $BACKUP_ROOT/expenseflow-$STAMP.tar.gz"
