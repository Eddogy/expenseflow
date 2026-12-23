#!/usr/bin/env bash
# Backup: the database (SQL Server BACKUP) + document files → one .tar.gz in ~/expenseflow-backups.
# Run: bash ~/ExpenseFlow/deploy/backup.sh (every night by cron, see deploy/README.md). Changes no data.
# Copies older than 14 days are removed (only expenseflow-*.tar.gz; subfolders are not touched).
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-$HOME/expenseflow-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# From the root of the project, so that docker compose finds .env
cd "$(dirname "$0")/.."
mkdir -p "$BACKUP_ROOT"
chmod 700 "$BACKUP_ROOT" # the copies have personal data (names, receipts): only the owner can read them

# 1. A copy of the database inside the container: the container itself takes the sa password, the script does not need it.
docker compose exec -T db mkdir -p /var/opt/mssql/backup
docker compose exec -T db sh -c '/opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD"' <<'SQL'
BACKUP DATABASE [ExpenseFlowDb]
  TO DISK = N'/var/opt/mssql/backup/ExpenseFlowDb.bak'
  WITH INIT, CHECKSUM;
GO
SQL
docker compose cp db:/var/opt/mssql/backup/ExpenseFlowDb.bak "$WORK/ExpenseFlowDb.bak"

# 2. Document files. Data protection keys are not copied: without them people only have to sign in again.
docker compose cp api:/app/data/receipts "$WORK/receipts"

# 3. Everything into one archive; old copies are removed
tar -czf "$BACKUP_ROOT/expenseflow-$STAMP.tar.gz" -C "$WORK" .
find "$BACKUP_ROOT" -maxdepth 1 -name 'expenseflow-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "Backup: $BACKUP_ROOT/expenseflow-$STAMP.tar.gz"
