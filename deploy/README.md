# ExpenseFlow paskelbimas internete

**Tikslas:** svetainė pasiekiama adresu `https://<domenas>`, programėlė atsisiunčiama iš `https://<domenas>/downloads/expenseflow.apk`.

- Veiksmus Azure portale, DuckDNS ir serveryje (paskyros, slaptažodžiai, mokamos paslaugos) atlieka sistemos savininkas.
- ⚠ `docker compose down -v` serveryje ištrintų DB ir čekius – **niekada**.

## 0. Kaip tai atrodo

```
Naudotojo naršyklė / telefonas
   │  https://<domenas>   (internete atviri tik 80 ir 443; 22 – SSH administravimui)
   ▼
caddy (HTTPS sertifikatas) ──► web (nginx: svetainė, /downloads) ──/api──► api (.NET) ──► db (SQL Server Express)
                                                    tomai: sqldata (DB), receipts (čekiai), dpkeys (raktai), caddy_data (sertifikatas)
Visi konteineriai – vienoje Linux virtualioje mašinoje (Azure, Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM).
```

| Failas | Kam |
|---|---|
| `docker-compose.yml` | tas pats kaip kompiuteryje: `web`, `api`, `db` |
| `deploy/docker-compose.prod.yml` | tik skirtumai serveriui: `caddy`, SQL Server Express, APK aplankas, žurnalų ribos |
| `deploy/Caddyfile` | HTTPS ir persiuntimas į nginx |
| `deploy/backup.sh` | atsarginė kopija: DB + čekiai |
| `.env` (tik serveryje, ne git) | slaptažodžiai, domenas |

## 1. Ko reikės ir kiek kainuoja

- **Azure for Students** (azure.microsoft.com/free/students): prisijungiama mokymo įstaigos el. paštu → 100 $ kreditas 12 mėn., banko kortelės nereikia. VM `Standard_B2s` (2 vCPU, 4 GB RAM) ≈ 30–40 $/mėn. (+ diskas ir IP – keli $) → kredito užtenka ~2–3 mėn., todėl VM verta kurti **likus 2–3 savaitėms** iki tada, kai sistema turi veikti. Išlaidos – Azure → *Cost Management*.
- **Domenas:** DuckDNS (duckdns.org, prisijungimas per GitHub) – nemokamas `<vardas>.duckdns.org`. Kiti būdai – 3 skyriuje.
- **SSH raktas** savo kompiuteryje (PowerShell): `ssh-keygen -t ed25519` (Enter, Enter) → viešasis raktas – `$HOME\.ssh\id_ed25519.pub`. Privatusis raktas (`id_ed25519`) niekur nesiunčiamas.
- Laiko pirmą kartą – ~1–2 val.

## 2. Virtuali mašina (Azure portalas)

portal.azure.com → **Virtual machines** → **Create** → **Azure virtual machine**:

| Laukas | Reikšmė |
|---|---|
| Subscription | Azure for Students |
| Resource group | naujas `expenseflow-rg` (vėliau viskas ištrinama vienu kartu) |
| Virtual machine name | `expenseflow-vm` |
| Region | arčiausias leidžiamas: *Poland Central*, *Sweden Central*, *North Europe*… Studentų prenumerata leidžia ne visus – jei klaida `RequestDisallowedByAzure`, rinktis kitą |
| Image | **Ubuntu Server 24.04 LTS – x64 Gen2** (SQL Server konteineris veikia tik x64) |
| Size | **Standard_B2s** arba **Standard_B2als_v2** (2 vCPU, 4 GiB) – SQL Server reikia ≥ 2 GB |
| Authentication type | SSH public key; Username `azureuser`; *Use existing public key* → įklijuoti `id_ed25519.pub` turinį |
| Public inbound ports | **SSH (22), HTTP (80), HTTPS (443)** |
| Disks → OS disk type | Standard SSD (30 GB pakanka) |
| Networking → Public IP | naujas (Standard – statinis: perkrovus VM, IP nesikeičia) |

**Review + create** → **Create**. Po ~2 min. VM puslapyje matomas **Public IP address**.

SSH galima apriboti savo IP: VM → **Networking** → taisyklė *SSH* → *Source*: **My IP address** → *Save* (pasikeitus tinklui – atnaujinti). Jei IP dažnai keičiasi (pvz., mobilusis internetas), apribojimas gali užrakinti prieigą; tada pakanka to, kad SSH slaptažodžiai išjungti (Azure su SSH raktu juos išjungia pats) – įleidžiamas tik raktas.

> Ugniasienė – **Azure tinklo taisyklės** (NSG). `ufw` serveryje nepasikliauk: Docker publikuojami prievadai jį apeina.

## 3. Domenas (DNS)

1. duckdns.org → prisijungti → *sub domain* `<vardas>` → **add domain**.
2. *current ip* → įrašyti VM viešą IP → **update ip**.
3. Patikra (PowerShell): `Resolve-DnsName <vardas>.duckdns.org` → rodo VM IP.

Kiti būdai: Azure viešas IP → *Configuration* → *DNS name label* → `<vardas>.<regionas>.cloudapp.azure.com` (be papildomos paskyros); arba nemokamas domenas metams iš GitHub Student Developer Pack (`.me`, `.tech`) – jo DNS nustatymuose A įrašas → VM IP.

## 4. Serverio paruošimas (vieną kartą)

Prisijungti: `ssh azureuser@<IP arba domenas>`

```bash
# 4.1 Atnaujinimai (vėliau saugumo atnaujinimus Ubuntu diegia pats – unattended-upgrades)
sudo apt-get update && sudo apt-get -y upgrade

# 4.2 Swap 4 GB: veikimui 4 GB RAM užtenka, bet kompiliuojant (dotnet, npm) šalia SQL Server – pritrūktų
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 4.3 Docker Engine + Compose iš oficialios Docker saugyklos (docs.docker.com/engine/install/ubuntu)
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER   # docker be sudo; tada „exit“ ir prisijungti iš naujo
```

Patikra: `docker compose version`. (`docker` grupė = administratoriaus teisės; priimtina, kai serveriu naudojasi tik administratorius.)

## 5. Kodas ir paslaptys

```bash
# 5.1 Prieiga prie GitHub saugyklos – tik skaitymo „deploy key“ (ne asmeninis slaptažodis ir ne žetonas)
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" -C "expenseflow-vm"
cat ~/.ssh/github_deploy.pub   # GitHub → saugykla → Settings → Deploy keys → Add deploy key („Allow write access“ – NE)
printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n' >> ~/.ssh/config
git clone git@github.com:<savininkas>/ExpenseFlow.git ~/ExpenseFlow
cd ~/ExpenseFlow

# 5.2 .env – tik serveryje (į git nekeliamas)
cp .env.example .env
nano .env                    # reikšmės – lentelėje žemiau; išsaugoti – Ctrl+O, Enter, Ctrl+X
chmod 600 .env               # skaityti gali tik savininkas
mkdir -p deploy/downloads    # APK aplankas (8 sk.); sukurtas savo naudotoju – todėl į jį galima kelti failus
```

| Kintamasis | Kaip gauti (serveryje) |
|---|---|
| `SA_PASSWORD` | `echo "Sa1-$(openssl rand -hex 12)"` |
| `JWT_KEY` | `openssl rand -base64 48` |
| `DEMO_PASSWORD` | `echo "Ef1-$(openssl rand -hex 4)"` – trumpas (įvedamas telefone), bet atsitiktinis; **ne** `Expense123!` |
| `DOMAIN` | `<vardas>.duckdns.org` |
| `COMPOSE_FILE` | `docker-compose.yml:deploy/docker-compose.prod.yml` – tada užtenka `docker compose …` be dviejų `-f` |

⚠ `DEMO_PASSWORD` įrašomas tik į **tuščią** DB (pirmą kartą). Vėliau pakeitus `.env`, paskyrų slaptažodžiai nebepasikeis.

## 6. Paleidimas ir patikra

```bash
cd ~/ExpenseFlow
docker compose up -d --build     # pirmą kartą ~10–15 min. (siunčiami atvaizdai, kompiliuojama)
docker compose ps                # po 1–2 min.: db ir web – healthy, api ir caddy – running
docker compose logs caddy | grep -i "certificate obtained"
```

Iš savo kompiuterio:
- Naršyklėje `https://<domenas>` – prisijungimo puslapis, spynelė (sertifikatas galioja).
- `https://<domenas>/api/v1/health` → `Healthy`; `/swagger` ir `/scalar` atsidaro.
- PowerShell `curl.exe -sI https://<domenas>` – yra `strict-transport-security`, `content-security-policy`, `x-frame-options`.
- `curl.exe -sI http://<domenas>` → `308` ir `Location: https://…` (HTTP nukreipiamas į HTTPS).
- `Test-NetConnection <domenas> -Port 1433` ir `-Port 8080` → `TcpTestSucceeded : False` (DB ir nginx iš interneto nepasiekiami).
- Pasirinktinai: securityheaders.com ir ssllabs.com/ssltest – nepriklausomas įvertinimas.

## 7. Paskyros ir demonstraciniai duomenys

Pirmą kartą seederis įkelia demo duomenis (26 darbuotojai, 72 išlaidos, 66 čekiai…) ir paskyras visiems darbuotojams su `DEMO_PASSWORD`. Datos perstumiamos taip, kad naujausia išlaida būtų prieš 3 dienas **įkėlimo dieną**, o taisyti galima tik 90 d. – todėl pirmą kartą paleisti likus ≤ 2–3 savaitėms iki demonstracijos.

| Vaidmuo | Paskyra | Ką parodyti |
|---|---|---|
| D1 Darbuotojas | `paulius.jankauskas@expenseflow.lt` | nauja išlaida, čekis, programėlė |
| V1 Vadovė | `egle.petrauskiene@expenseflow.lt` | tvirtinimas ir atmetimas |
| V1 Direktorius | `tomas.kazlauskas@expenseflow.lt` | vadovų išlaidos (R12) |
| B1 Buhalterė | `gabija.zukauskiene@expenseflow.lt` | apmokėjimas, ataskaitos, CSV |
| A1 Administratorius | `lukas.butkus@expenseflow.lt` | naudotojai ir vaidmenys |

- Slaptažodį perduoti tiesiogiai tiems, kam jo reikia – ne saugykloje ir ne viešai.
- 5 klaidingi bandymai → paskyra užrakinama 15 min. (NF17, apsauga nuo slaptažodžių spėliojimo – OWASP A07). Verta turėti atsarginę tos pačios rolės paskyrą (V1 – Eglė ir Tomas).
- Tik išgalvoti duomenys: tikrų čekių ir asmens duomenų į viešą serverį nekelti (BDAR).
- Pradinius duomenis grąžinti – 9.4 su „pradine“ kopija (9.3).

## 8. Programėlės APK atsisiuntimas

APK surenkamas savo kompiuteryje su `EXPO_PUBLIC_API_URL=https://<domenas>` – žr. [`mobile/README.md`](../mobile/README.md). Įkelti į serverį (PowerShell, aplankas `mobile`):

```powershell
scp android\app\build\outputs\apk\release\app-release.apk azureuser@<domenas>:~/ExpenseFlow/deploy/downloads/expenseflow.apk
```

Atsisiuntimo nuoroda: `https://<domenas>/downloads/expenseflow.apk` (patogu pateikti ir QR kodu). Naujo atvaizdo ir perkrovimo nereikia – nginx failą ima iš aplanko `deploy/downloads`.

Diegimas telefone (Android):
1. Atidaryti nuorodą Chrome → atsisiųsti → **Atidaryti**.
2. Telefonas paprašys leisti **Chrome** diegti nežinomas programas – leisti.
3. Google Play Protect gali perspėti apie nežinomą kūrėją → **Daugiau informacijos → Vis tiek įdiegti**. Samsung su įjungtu **Auto Blocker** (Nustatymai → Sauga ir privatumas) diegti neleis – laikinai išjungti.
4. Pirmam čekio atpažinimui reikia interneto: ML Kit modelį vieną kartą atsiunčia „Google Play paslaugos“; toliau atpažįstama telefone, nuotrauka niekur nesiunčiama. Telefone be Google Play paslaugų atpažinimo nebus – forma pildoma ranka.
5. Prisijungti ta pačia paskyra kaip svetainėje.

> Google paskelbė, kad ir už Play ribų platinamas programas reikės registruoti patvirtintam kūrėjui (pirmiausia keliose šalyse nuo 2026 m. rugsėjo, kitur – vėliau). Prieš platinant patikrinti, ar tai jau taikoma Lietuvoje; jei taip – programėlę rodyti savo telefone arba emuliatoriuje.

## 9. Atsarginės kopijos

### 9.1 Kas naktį (cron)

```bash
bash ~/ExpenseFlow/deploy/backup.sh     # pirmas bandymas ranka → ~/expenseflow-backups/expenseflow-<data>.tar.gz
crontab -e                              # pridėti eilutę (kasdien 02:30 UTC):
30 2 * * * bash $HOME/ExpenseFlow/deploy/backup.sh >> $HOME/expenseflow-backups/backup.log 2>&1
```

Archyve – `ExpenseFlowDb.bak` (SQL Server `BACKUP DATABASE`: nuosekli DB kopija, net kai sistema veikia; DB failų „gyvai“ kopijuoti negalima) ir `receipts/` (čekių failai). Laikoma 14 dienų.

### 9.2 Kopija ne serveryje

Disko gedimas ar ištrinta VM nusineštų ir kopijas – kartą per savaitę jas parsisiųsti į savo kompiuterį (PowerShell):

```powershell
mkdir C:\ExpenseFlow-kopijos -Force
scp "azureuser@<domenas>:~/expenseflow-backups/expenseflow-*.tar.gz" C:\ExpenseFlow-kopijos\
```

Kopijose – asmens duomenys: laikyti tik savo kompiuteryje, nebereikalingas ištrinti.

### 9.3 „Pradinė“ kopija

Iškart po pirmo paleidimo (6 sk.) – kopija, į kurią galima grįžti prieš demonstraciją (bandymai duomenis pakeis):

```bash
bash ~/ExpenseFlow/deploy/backup.sh
mkdir -p ~/expenseflow-backups/pradine && mv ~/expenseflow-backups/expenseflow-*.tar.gz ~/expenseflow-backups/pradine/
```

Poaplankio `pradine` 14 d. valymas neliečia.

### 9.4 Atkūrimas

⚠ **Pakeičia dabartinius duomenis kopijos turiniu** – tik sąmoningai.

```bash
cd ~/ExpenseFlow
mkdir -p /tmp/atkurimas && tar -xzf ~/expenseflow-backups/pradine/expenseflow-<data>.tar.gz -C /tmp/atkurimas
docker compose stop api                       # atkuriant DB niekas neturi ja naudotis
docker compose exec -T db mkdir -p /var/opt/mssql/backup
docker compose cp /tmp/atkurimas/ExpenseFlowDb.bak db:/var/opt/mssql/backup/restore.bak
docker compose exec -T -u root db chown mssql:root /var/opt/mssql/backup/restore.bak   # SQL Server turi galėti skaityti failą (kitaip „Access is denied“)
docker compose exec -T db sh -c '/opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD"' <<'SQL'
RESTORE DATABASE [ExpenseFlowDb] FROM DISK = N'/var/opt/mssql/backup/restore.bak' WITH REPLACE;
GO
SQL
docker compose start api
docker compose cp /tmp/atkurimas/receipts/. api:/app/data/receipts/
docker compose exec -u root api chown -R 1654:1654 /app/data/receipts   # failai turi priklausyti API naudotojui (APP_UID)
rm -rf /tmp/atkurimas
```

## 10. Atnaujinimas

```bash
cd ~/ExpenseFlow && bash deploy/backup.sh && git pull && docker compose up -d --build
docker image prune -f    # pašalina nebenaudojamus senus atvaizdus (tomų – DB ir čekių – neliečia)
```

**Jei serveryje nėra git saugyklos** (kodas perkeltas be git, „deploy key“ nereikia): iš savo kompiuterio (Git Bash, ne PowerShell – PowerShell sugadina dvejetainį srautą), projekto aplanke:

```bash
H=azureuser@<domenas>
ssh $H 'cd ~/ExpenseFlow && bash deploy/backup.sh'
git archive --format=tar HEAD -- . ':(exclude)docs' ':(exclude)design' | ssh $H 'tar -x -C ~/ExpenseFlow'
ssh $H 'cd ~/ExpenseFlow && docker compose up -d --build'
```

Siunčiami tik į git įtraukti failai, todėl `.env` (jo git nesiunčia) nepaliečiamas.

- Migracijos pritaikomos pačios (`Database__MigrateOnStartup`), todėl prieš atnaujinimą – visada atsarginė kopija.
- Atvaizdų versijos (`docker-compose.yml`, Dockerfile'ai) atnaujinamos sąmoningai (NF14: planiniai atnaujinimai – kartą per mėnesį, kritinės saugumo pataisos – per 2 darbo dienas) – nauja versija išbandoma kompiuteryje ir tik tada įkeliama į serverį.

## 11. Saugumo kontrolinis sąrašas (NF19 „tik HTTPS“; OWASP A02, A04, A07)

- [ ] Internete atviri tik 80 ir 443; SSH 22 – tik raktu (jei įmanoma – tik iš savo IP).
- [ ] Iš išorės DB (1433) ir nginx (8080) nepasiekiami (`Test-NetConnection` → False).
- [ ] `.env` – `chmod 600`, ne git; `DEMO_PASSWORD` ≠ `Expense123!`.
- [ ] HTTPS, HSTS ir nukreipimas http → https (`curl.exe -sI`).
- [ ] Veikia naktinė kopija (9.1) ir yra kopija savo kompiuteryje (9.2).
- [ ] Kai Swagger nebereikia – `OpenApi__Enabled: "false"` (`deploy/docker-compose.prod.yml`) arba VM sustabdyta.

## 12. Sustabdymas ir pašalinimas

- Laikinai: Azure → VM → **Stop** – už procesorių nebemokama (diskas ir IP – keli $/mėn.). Vėl įjungus – tas pats IP, sistema pasileidžia pati (`restart: unless-stopped`).
- Visam laikui: pirmiausia `backup.sh` ir kopija į kompiuterį (9.2), tada Azure → *Resource groups* → `expenseflow-rg` → **Delete** (⚠ VM, diskas ir duomenys ištrinami negrįžtamai).

## 13. Dažnos bėdos

| Požymis | Priežastis ir sprendimas |
|---|---|
| Caddy žurnale „challenge failed“, „no such host“ | DNS dar nerodo į IP (DuckDNS – *update ip*, palaukti kelias min.) arba Azure taisyklėse uždaryti 80 / 443 |
| Let's Encrypt „rate limit“ | per daug bandymų – palaukti valandą; tomo `caddy_data` netrinti (ten sertifikatas) |
| `502 Bad Gateway` | API dar kyla arba nukrito: `docker compose logs api` |
| `api` nuolat persikrauna, žurnale „DemoPassword netenkina“ | per silpnas `DEMO_PASSWORD` (reikia didžiosios raidės, skaičiaus ir simbolio) – pataisyti `.env`, `docker compose up -d` |
| Kompiliuojant – `Killed` / „out of memory“ | nėra swap (4.2) |
| `bash: $'\r': command not found` | `backup.sh` su Windows eilučių pabaigomis: `sed -i 's/\r$//' deploy/backup.sh`; saugykloje – `.gitattributes` eilutė `*.sh text eol=lf` |
| Azure: `RequestDisallowedByAzure` | prenumerata neleidžia to regiono ar dydžio – rinktis kitą |
| Telefone „App not installed“ | jau įdiegta programėlė pasirašyta kitu raktu (pašalinti seną) arba naujo APK `versionCode` mažesnis |
| Programėlėje „Serveris nepasiekiamas“ | APK surinktas su kitu `EXPO_PUBLIC_API_URL`, serveris išjungtas arba sertifikatas negalioja |

## 14. Atsarginis planas

Jei serveris neveikia: svetainę galima paleisti savo kompiuteryje (`docker compose up -d` → `http://localhost:8080`), programėlę – emuliatoriuje ar telefone per `adb reverse tcp:8080 tcp:8080` (development build). Abu būdus verta patikrinti iš anksto.
