# Putting ExpenseFlow on the internet

[Lietuviškai](README.lt.md)

The result: the website at `https://<your domain>`, and the Android app downloaded from `https://<your domain>/downloads/expenseflow.apk`.
To only try the system, none of this is needed: `start.ps1` or `start.sh` runs it on your own computer.

> `docker compose down -v` on the server deletes the database and all receipts. Never run it there.

## How it looks

```
browser or phone
   │  https://<your domain>      (open to the internet: 80 and 443, and 22 for the administrator)
   ▼
caddy (HTTPS certificate) ──► web (nginx: the website, /downloads) ──/api──► api (.NET) ──► db (SQL Server Express)
```

Everything runs in containers on one Linux machine. The database, the receipts, the keys and the certificate are kept in Docker volumes.

| File | What it is for |
|---|---|
| `docker-compose.yml` | The same as on your own computer: `web`, `api`, `db`. The test bank and the test accounts are not started on a server |
| `deploy/docker-compose.prod.yml` | What a server adds: HTTPS, SQL Server Express, a folder for the APK, limits for logs |
| `deploy/docker-compose.company.yml` | For a real company: an empty system without the made-up people |
| `deploy/make-env.sh` | Makes `.env` with random secrets |
| `deploy/backup.sh` | A copy of the database and the receipts |

## 1. What you need

- **A Linux server** with an x64 processor, 2 cores and 4 GB of memory (SQL Server does not run on ARM). The steps below were tried on Ubuntu 24.04 in Azure,
  size `Standard_B2s`, about 30–40 $ a month.
- **A domain** with an A record to the server's address. A free one: duckdns.org, or the *DNS name label* of the public address in Azure.
- **An SSH key**: `ssh-keygen -t ed25519`. Only the `.pub` file goes to the server.

In Azure: *Virtual machines* → *Create*, image *Ubuntu Server 24.04 LTS x64*, sign-in with your SSH public key, ports 22, 80 and 443, a static public address.
If a region is refused with `RequestDisallowedByAzure`, choose another one.

Use the firewall of the provider (in Azure, the network rules) and not `ufw`: ports published by Docker go around it.

## 2. Preparing the server (once)

```bash
sudo apt-get update && sudo apt-get -y upgrade

# 4 GB of swap: the system runs in 4 GB of memory, but building it next to SQL Server needs more
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Docker from its own repository (docs.docker.com/engine/install/ubuntu)
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER   # then "exit" and sign in again
```

Being in the `docker` group is the same as being an administrator, so only the administrator should have an account on this server.

## 3. The code and the secrets

```bash
git clone https://github.com/Eddogy/expenseflow.git ~/ExpenseFlow
cd ~/ExpenseFlow
mkdir -p deploy/downloads                          # the APK goes here
bash deploy/make-env.sh <your domain> --company    # an empty system for a real company
```

Without `--company` the system starts with made-up people, so that there is something to show.

`make-env.sh` makes `.env`, which only you can read, and shows the password of the made-up accounts once. It changes nothing if `.env` exists.
That password works only for an **empty** database: changing it in `.env` later does not change the accounts.

## 4. Start and check

```bash
docker compose up -d --build     # the first time 10–15 minutes
docker compose ps                # after a minute or two: db and web are healthy, api and caddy are running
docker compose logs caddy | grep -i "certificate obtained"
```

From your own computer:

- `https://<your domain>` shows the sign-in page, and `/api/v1/health` answers `Healthy`.
- `curl -sI http://<your domain>` answers `308` and sends to `https://`.
- `curl -sI https://<your domain>` has `strict-transport-security`, `content-security-policy` and `x-frame-options`.
- Ports 1433 and 8080 do not answer (in PowerShell: `Test-NetConnection <your domain> -Port 1433`).

## 5. A real company: the first start

With `--company` the system is empty. The first page asks for a code that only the owner of the server can see:

```bash
docker compose logs api | grep "Setup code"
```

The rest is on the page: the company, the first administrator, the list of people from Excel and their invitations. The accountant pays people back with a file
for the company's own bank, because there is no test bank here.

## 6. Signing in with Microsoft or Google

Not required. People then use the account of their work email, need no new password, and when somebody leaves, the company closes one account.
The return address is the same for both: `https://<your domain>/api/v1/auth/company/callback`.

**Microsoft** (entra.microsoft.com)

1. *App registrations* → *New registration*. Accounts of **this organisation only** (single tenant). *Redirect URI*: *Web* and the return address.
2. *Certificates & secrets* → *New client secret*. Copy the *Value*: it is shown once, and it expires.
3. *Token configuration* → *Add optional claim* → *ID* → `email`.

**Google** (console.cloud.google.com, needs Google Workspace)

1. *Google Auth Platform* → *Audience*: **Internal**. Otherwise anybody with a Google account could try to sign in.
2. *Clients* → *Create client* → *Web application* → *Authorized redirect URIs*: the return address.

Put the values into `.env` and run `docker compose up -d`:

| Variable | Microsoft | Google |
|---|---|---|
| `COMPANY_SIGN_IN_URL` | `https://login.microsoftonline.com/<Directory (tenant) ID>/v2.0` | `https://accounts.google.com` |
| `COMPANY_SIGN_IN_ID` | Application (client) ID | Client ID |
| `COMPANY_SIGN_IN_SECRET` | The value of the client secret | Client secret |
| `COMPANY_SIGN_IN_NAME` | `Microsoft` | `Google` |
| `COMPANY_SIGN_IN_TRUST_EMAILS` | `true` | leave it out |

The server refuses the addresses `/common`, `/organizations` and `/consumers`: they would let in accounts of any company.

This was tried with the test service that comes with the project (`src/ExpenseFlow.TestIdentity`), which speaks the same protocol, and not yet with a real
Microsoft or Google company.

## 7. The Android app

[Build the APK](../mobile/README.md) on your own computer and copy it to the server. One APK is enough for everybody: it asks for the address of the server.

```bash
scp app-release.apk <user>@<your domain>:~/ExpenseFlow/deploy/downloads/expenseflow.apk
```

It can be downloaded at once, without a restart. On the phone:

1. Open the link in Chrome, download, open. Allow Chrome to install unknown apps.
2. Play Protect may warn about an unknown developer: *More details* → *Install anyway*. A Samsung phone with *Auto Blocker* turned on refuses it.
3. The first reading of a receipt needs the internet: Google Play services download the model once. After that the phone reads receipts by itself and the photo goes nowhere.

Google has announced that apps from outside its store will also need a registered developer. Check whether this already applies in your country.

## 8. Backups

```bash
bash ~/ExpenseFlow/deploy/backup.sh     # try it by hand: ~/expenseflow-backups/expenseflow-<date>.tar.gz
crontab -e                              # and add this line, every night at 02:30:
30 2 * * * bash $HOME/ExpenseFlow/deploy/backup.sh >> $HOME/expenseflow-backups/backup.log 2>&1
```

The archive has the database (`BACKUP DATABASE`, so it is consistent while people work) and the receipts. Copies are kept for 14 days.

A broken disk would take the copies with it, so download them once a week: `scp "<user>@<your domain>:~/expenseflow-backups/expenseflow-*.tar.gz" .`
They contain personal data: keep them only where nobody else can read them, and delete the old ones.

**Restoring replaces everything that is in the system now:**

```bash
cd ~/ExpenseFlow
mkdir -p /tmp/restore && tar -xzf ~/expenseflow-backups/expenseflow-<date>.tar.gz -C /tmp/restore
docker compose stop api                       # nobody may use the database while it is being restored
docker compose exec -T db mkdir -p /var/opt/mssql/backup
docker compose cp /tmp/restore/ExpenseFlowDb.bak db:/var/opt/mssql/backup/restore.bak
docker compose exec -T -u root db chown mssql:root /var/opt/mssql/backup/restore.bak
docker compose exec -T db sh -c '/opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD"' <<'SQL'
RESTORE DATABASE [ExpenseFlowDb] FROM DISK = N'/var/opt/mssql/backup/restore.bak' WITH REPLACE;
GO
SQL
docker compose start api
docker compose cp /tmp/restore/receipts/. api:/app/data/receipts/
docker compose exec -u root api chown -R 1654:1654 /app/data/receipts   # the user the API runs as
rm -rf /tmp/restore
```

## 9. Updating

```bash
cd ~/ExpenseFlow && bash deploy/backup.sh && git pull && docker compose up -d --build
docker image prune -f    # removes old images; the database and the receipts stay
```

The database is changed to the new version at the start, so always make a copy first.

## 10. Security checklist

- [ ] Only 80 and 443 are open to everybody. SSH takes a key and no password, if possible only from your own address.
- [ ] 1433 and 8080 do not answer from outside.
- [ ] `.env` can be read only by its owner and is not in git.
- [ ] `http://` leads to `https://`.
- [ ] The nightly copy works, and there is a copy outside the server.
- [ ] `OpenApi__Enabled` is `"false"` in `deploy/docker-compose.prod.yml` when nobody needs the description of the API (with `--company` it already is).
- [ ] With the made-up people: no real receipts or personal data in the system. Five wrong passwords lock an account for 15 minutes.

## 11. When something does not work

| What you see | Why, and what to do |
|---|---|
| "challenge failed" or "no such host" in the Caddy log | The domain does not point to the server yet, or ports 80 and 443 are closed |
| Let's Encrypt "rate limit" | Too many tries: wait an hour. Do not delete the `caddy_data` volume, the certificate is there |
| `502 Bad Gateway` | The API is still starting or has stopped: `docker compose logs api` |
| `api` restarts again and again, "does not meet the password rules" in its log | `DEMO_PASSWORD` is too weak: it needs a capital letter, a digit and a symbol |
| `Killed` or "out of memory" while building | There is no swap (step 2) |
| `bash: $'\r': command not found` | The file has Windows line ends: `sed -i 's/\r$//' deploy/backup.sh` |
| "App not installed" on the phone | An app signed with another key is already there: remove it first. Or the new APK has a lower `versionCode` |
| The app does not reach the server | A wrong address (*Change the address* on the sign-in screen), or the certificate is not valid |
