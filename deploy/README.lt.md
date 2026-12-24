# ExpenseFlow paskelbimas internete

[English](README.md)

Rezultatas: svetainė adresu `https://<jūsų domenas>`, o „Android“ programėlė atsisiunčiama iš `https://<jūsų domenas>/downloads/expenseflow.apk`.
Jei norite tik išbandyti, viso to nereikia: `start.ps1` arba `start.sh` sistemą paleidžia jūsų kompiuteryje.

> `docker compose down -v` serveryje ištrintų duomenų bazę ir visus čekius. Niekada ten to nevykdykite.

## Kaip tai atrodo

```
naršyklė arba telefonas
   │  https://<jūsų domenas>     (internete atviri 80 ir 443, administratoriui – dar 22)
   ▼
caddy (HTTPS sertifikatas) ──► web (nginx: svetainė, /downloads) ──/api──► api (.NET) ──► db (SQL Server Express)
```

Viskas veikia konteineriuose viename „Linux“ kompiuteryje. Duomenų bazė, čekiai, raktai ir sertifikatas laikomi „Docker“ tomuose.

| Failas | Kam |
|---|---|
| `docker-compose.yml` | Tas pats kaip savo kompiuteryje: `web`, `api`, `db`. Testinis bankas ir testinės paskyros serveryje nepaleidžiami |
| `deploy/docker-compose.prod.yml` | Ką prideda serveris: HTTPS, „SQL Server Express“, aplankas programėlei, žurnalų ribos |
| `deploy/docker-compose.company.yml` | Tikrai įmonei: tuščia sistema be išgalvotų žmonių |
| `deploy/make-env.sh` | Sukuria `.env` su atsitiktinėmis paslaptimis |
| `deploy/backup.sh` | Duomenų bazės ir čekių kopija |

## 1. Ko reikės

- **„Linux“ serverio** su x64 procesoriumi, 2 branduoliais ir 4 GB atminties („SQL Server“ su ARM neveikia). Žingsniai išbandyti „Azure“ su „Ubuntu 24.04“,
  dydis `Standard_B2s`, apie 30–40 $ per mėnesį.
- **Domeno**, kurio A įrašas rodo į serverio adresą. Nemokamas: duckdns.org arba „Azure“ viešojo adreso *DNS name label*.
- **SSH rakto**: `ssh-keygen -t ed25519`. Į serverį keliamas tik `.pub` failas.

„Azure“: *Virtual machines* → *Create*, atvaizdas *Ubuntu Server 24.04 LTS x64*, prisijungimas SSH viešuoju raktu, prievadai 22, 80 ir 443, pastovus viešas adresas.
Jei regionas atmetamas su `RequestDisallowedByAzure`, rinkitės kitą.

Naudokite tiekėjo ugniasienę („Azure“ – tinklo taisykles), o ne `ufw`: „Docker“ paskelbti prievadai ją apeina.

## 2. Serverio paruošimas (vieną kartą)

```bash
sudo apt-get update && sudo apt-get -y upgrade

# 4 GB „swap“: veikti užtenka ir 4 GB atminties, bet surenkant šalia „SQL Server“ reikia daugiau
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# „Docker“ iš jo paties saugyklos (docs.docker.com/engine/install/ubuntu)
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER   # tada „exit“ ir prisijungti iš naujo
```

Kas yra `docker` grupėje, tas turi administratoriaus teises, todėl paskyrą šiame serveryje turėtų turėti tik administratorius.

## 3. Kodas ir paslaptys

```bash
git clone https://github.com/Eddogy/expenseflow.git ~/ExpenseFlow
cd ~/ExpenseFlow
mkdir -p deploy/downloads                          # čia dedama programėlė
bash deploy/make-env.sh <jūsų domenas> --company   # tuščia sistema tikrai įmonei
```

Be `--company` sistema paleidžiama su išgalvotais žmonėmis, kad būtų ką parodyti.

`make-env.sh` sukuria `.env`, kurį perskaityti galite tik jūs, ir vieną kartą parodo išgalvotų paskyrų slaptažodį. Jei `.env` jau yra, nieko nekeičia.
Tas slaptažodis galioja tik **tuščiai** duomenų bazei: vėliau pakeitus `.env`, paskyros nepasikeičia.

## 4. Paleidimas ir patikra

```bash
docker compose up -d --build     # pirmą kartą 10–15 min.
docker compose ps                # po minutės kitos: db ir web – healthy, api ir caddy – running
docker compose logs caddy | grep -i "certificate obtained"
```

Iš savo kompiuterio:

- `https://<jūsų domenas>` rodo prisijungimo puslapį, o `/api/v1/health` atsako `Healthy`.
- `curl -sI http://<jūsų domenas>` atsako `308` ir nukreipia į `https://`.
- `curl -sI https://<jūsų domenas>` turi `strict-transport-security`, `content-security-policy` ir `x-frame-options`.
- Prievadai 1433 ir 8080 neatsako („PowerShell“: `Test-NetConnection <jūsų domenas> -Port 1433`).

## 5. Tikra įmonė: pirmas paleidimas

Su `--company` sistema tuščia. Pirmas puslapis paprašo kodo, kurį mato tik serverio savininkas:

```bash
docker compose logs api | grep "Setup code"
```

Toliau viskas puslapyje: įmonė, pirmas administratorius, žmonių sąrašas iš „Excel“ ir kvietimai. Buhalteris pinigus grąžina atsisiuntęs failą savo įmonės bankui,
nes testinio banko čia nėra.

## 6. Prisijungimas „Microsoft“ arba „Google“ paskyra

Nebūtina. Žmonės jungiasi darbo pašto paskyra, naujo slaptažodžio nereikia, o kam nors išėjus įmonė uždaro vieną paskyrą.
Grįžimo adresas abiem atvejais tas pats: `https://<jūsų domenas>/api/v1/auth/company/callback`.

**„Microsoft“** (entra.microsoft.com)

1. *App registrations* → *New registration*. Paskyros **tik šios organizacijos** (single tenant). *Redirect URI*: *Web* ir grįžimo adresas.
2. *Certificates & secrets* → *New client secret*. Nukopijuokite *Value*: ji rodoma vieną kartą, o jos galiojimas baigiasi.
3. *Token configuration* → *Add optional claim* → *ID* → `email`.

**„Google“** (console.cloud.google.com, reikia „Google Workspace“)

1. *Google Auth Platform* → *Audience*: **Internal**. Kitaip jungtis galėtų bandyti bet kas su „Google“ paskyra.
2. *Clients* → *Create client* → *Web application* → *Authorized redirect URIs*: grįžimo adresas.

Reikšmes įrašykite į `.env` ir paleiskite `docker compose up -d`:

| Kintamasis | „Microsoft“ | „Google“ |
|---|---|---|
| `COMPANY_SIGN_IN_URL` | `https://login.microsoftonline.com/<Directory (tenant) ID>/v2.0` | `https://accounts.google.com` |
| `COMPANY_SIGN_IN_ID` | Application (client) ID | Client ID |
| `COMPANY_SIGN_IN_SECRET` | „Client secret“ reikšmė | Client secret |
| `COMPANY_SIGN_IN_NAME` | `Microsoft` | `Google` |
| `COMPANY_SIGN_IN_TRUST_EMAILS` | `true` | nerašyti |

Adresų `/common`, `/organizations` ir `/consumers` serveris nepriima: su jais galėtų jungtis bet kurios įmonės paskyros.

Išbandyta su testine tarnyba, kuri yra kartu (`src/ExpenseFlow.TestIdentity`) ir kalba tuo pačiu protokolu, o su tikra „Microsoft“ ar „Google“ įmone dar ne.

## 7. „Android“ programėlė

[Surinkite APK](../mobile/README.md) savo kompiuteryje ir nukopijuokite į serverį. Vieno APK užtenka visiems: serverio adreso jis paklausia pats.

```bash
scp app-release.apk <naudotojas>@<jūsų domenas>:~/ExpenseFlow/deploy/downloads/expenseflow.apk
```

Atsisiųsti galima iškart, nieko perkrauti nereikia. Telefone:

1. Atidarykite nuorodą „Chrome“, atsisiųskite, atidarykite. Leiskite „Chrome“ diegti nežinomas programas.
2. „Play Protect“ gali perspėti apie nežinomą kūrėją: *Daugiau informacijos* → *Vis tiek įdiegti*. „Samsung“ su įjungtu *Auto Blocker* diegti neleidžia.
3. Pirmam čekio perskaitymui reikia interneto: „Google Play“ paslaugos vieną kartą atsiunčia modelį. Toliau telefonas skaito pats, nuotrauka niekur nekeliauja.

„Google“ paskelbė, kad ir ne iš jos parduotuvės diegiamoms programoms reikės registruoto kūrėjo. Pasitikrinkite, ar tai jau galioja jūsų šalyje.

## 8. Atsarginės kopijos

```bash
bash ~/ExpenseFlow/deploy/backup.sh     # pirmą kartą ranka: ~/expenseflow-backups/expenseflow-<data>.tar.gz
crontab -e                              # ir pridėkite eilutę – kas naktį 02:30:
30 2 * * * bash $HOME/ExpenseFlow/deploy/backup.sh >> $HOME/expenseflow-backups/backup.log 2>&1
```

Archyve yra duomenų bazė (`BACKUP DATABASE`, todėl kopija tvarkinga net žmonėms dirbant) ir čekiai. Kopijos laikomos 14 dienų.

Sugedęs diskas nusineštų ir kopijas, todėl kartą per savaitę jas parsisiųskite: `scp "<naudotojas>@<jūsų domenas>:~/expenseflow-backups/expenseflow-*.tar.gz" .`
Jose yra asmens duomenų: laikykite ten, kur niekas kitas neperskaitys, o senas ištrinkite.

**Atkūrimas pakeičia viską, kas dabar yra sistemoje:**

```bash
cd ~/ExpenseFlow
mkdir -p /tmp/restore && tar -xzf ~/expenseflow-backups/expenseflow-<data>.tar.gz -C /tmp/restore
docker compose stop api                       # kol atkuriama, baze niekas neturi naudotis
docker compose exec -T db mkdir -p /var/opt/mssql/backup
docker compose cp /tmp/restore/ExpenseFlowDb.bak db:/var/opt/mssql/backup/restore.bak
docker compose exec -T -u root db chown mssql:root /var/opt/mssql/backup/restore.bak
docker compose exec -T db sh -c '/opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD"' <<'SQL'
RESTORE DATABASE [ExpenseFlowDb] FROM DISK = N'/var/opt/mssql/backup/restore.bak' WITH REPLACE;
GO
SQL
docker compose start api
docker compose cp /tmp/restore/receipts/. api:/app/data/receipts/
docker compose exec -u root api chown -R 1654:1654 /app/data/receipts   # naudotojas, kuriuo veikia serveris
rm -rf /tmp/restore
```

## 9. Atnaujinimas

```bash
cd ~/ExpenseFlow && bash deploy/backup.sh && git pull && docker compose up -d --build
docker image prune -f    # pašalina senus atvaizdus; duomenų bazė ir čekiai lieka
```

Paleidžiama nauja versija pati pakeičia duomenų bazę, todėl prieš tai visada padarykite kopiją.

## 10. Saugumo sąrašas

- [ ] Visiems atviri tik 80 ir 443. SSH – tik su raktu, be slaptažodžio, jei galima – tik iš jūsų adreso.
- [ ] Iš išorės 1433 ir 8080 neatsako.
- [ ] `.env` gali skaityti tik savininkas, git'e jo nėra.
- [ ] `http://` nukreipia į `https://`.
- [ ] Naktinė kopija veikia, viena kopija yra ne serveryje.
- [ ] Kai API aprašo niekam nereikia, `deploy/docker-compose.prod.yml` faile `OpenApi__Enabled` yra `"false"` (su `--company` taip jau yra).
- [ ] Su išgalvotais žmonėmis: jokių tikrų čekių ir asmens duomenų. Po penkių klaidingų slaptažodžių paskyra užrakinama 15 minučių.

## 11. Kai kas nors neveikia

| Ką matote | Kodėl ir ką daryti |
|---|---|
| „Caddy“ žurnale „challenge failed“ arba „no such host“ | Domenas dar nerodo į serverį arba uždaryti 80 ir 443 prievadai |
| „Let's Encrypt“ – „rate limit“ | Per daug bandymų: palaukite valandą. `caddy_data` tomo netrinkite, ten sertifikatas |
| `502 Bad Gateway` | Serveris dar kyla arba sustojo: `docker compose logs api` |
| `api` vis persikrauna, žurnale „does not meet the password rules“ | `DEMO_PASSWORD` per silpnas: reikia didžiosios raidės, skaičiaus ir simbolio |
| Surenkant – `Killed` arba „out of memory“ | Nėra „swap“ (2 žingsnis) |
| `bash: $'\r': command not found` | Failas su „Windows“ eilučių pabaigomis: `sed -i 's/\r$//' deploy/backup.sh` |
| Telefone „App not installed“ | Jau įdiegta kitu raktu pasirašyta programėlė: pirma ją pašalinkite. Arba naujo APK `versionCode` mažesnis |
| Programėlė nepasiekia serverio | Neteisingas adresas (prisijungimo lange „Keisti adresą“) arba negalioja sertifikatas |
