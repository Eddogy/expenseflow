# ExpenseFlow

Darbuotojų išlaidų apskaitos ir tvirtinimo sistema mažai įmonei (20–50 darbuotojų): svetainė, serveris (API) ir
Android programėlė. Kursinis projektas, Kauno kolegija, Programų sistemos, 2026 m. **Būsena: baigta, versija 2.0.0.**

## Programėlė be serverio (šioje šakoje, versija 2.1.0)

Serveris internete išjungtas, todėl programėlė papildyta režimu **„Išbandyti be serverio“**: duomenys saugomi
telefone (AsyncStorage), prisijungiama be slaptažodžio kaip **darbuotojas** (pateikia, taiso, trina, ieško išlaidų,
nufotografuoja čekį) arba **vadovė** (patvirtina arba atmeta su komentaru).

- **APK (Android):** [ExpenseFlow-2.1.0.apk](https://github.com/Eddogy/expenseflow/releases/download/v2.1.0-be-serverio/ExpenseFlow-2.1.0.apk)
- Kodas: `mobile/src/demo/` (AsyncStorage saugykla ir pavyzdiniai duomenys), ekranai – `mobile/src/app/`
- Plačiau – [`mobile/README.md`](mobile/README.md)


## Kam skirta

Mažose įmonėse išlaidų dokumentai pasimeta, neaišku, kas patvirtinta ir kas jau apmokėta, pasitaiko dvigubų
kompensacijų. ExpenseFlow visą kelią sutvarko vienoje vietoje:

- **darbuotojas** užregistruoja išlaidą ir prisega dokumentą (čekį, sąskaitą); telefone čekį nufotografuoja, o
  programėlė pati atpažįsta sumą, datą ir pardavėją;
- **vadovas** patvirtina arba atmeta savo skyriaus išlaidas; buhalterės išlaidas tvirtina direktorius;
- **buhalteris** mato visas išlaidas, pažymi apmokėjimą, sudaro mėnesio ataskaitą (PDF, CSV);
- **administratorius** tvarko paskyras ir vaidmenis, mato veiksmų žurnalą.

Išlaidos kelias: *Pateikta → Patvirtinta → Apmokėta*, arba *Pateikta → Atmesta → pataisyta → vėl Pateikta*.

## Technologijos

| Dalis | Technologijos |
|---|---|
| Serveris | C# 14, .NET 10, ASP.NET Core Web API (`/api/v1`), EF Core 10, SQL Server 2025, ASP.NET Core Identity (svetainei – slapukas, programėlei – JWT), QuestPDF, OpenAPI + Swagger UI ir Scalar |
| Svetainė | React 19 + TypeScript (Vite), React Router, TanStack Query, React Hook Form, `openapi-fetch`; visi stiliai – viename faile `web/src/site.css` |
| Programėlė | React Native + Expo (TypeScript), čekio atpažinimas telefone (Google ML Kit) |
| Testai | xUnit + Testcontainers (tikras SQL Server), Vitest, Jest, Playwright |
| Paleidimas | Docker (3 konteineriai: `web`, `api`, `db`), Caddy (HTTPS serveryje), GitHub Actions (CI) |

## Kaip paleisti savo kompiuteryje (Windows, macOS, Linux)

Reikia tik **Docker Desktop** ([atsisiųsti](https://www.docker.com/products/docker-desktop/)) ir **git**.
Programuoti nieko nereikia: .NET, Node.js ir SQL Server veikia konteineriuose.

**1.** Įjunkite Docker Desktop ir palaukite, kol jis pasileis.

**2.** Atsisiųskite projektą ir paleiskite vieną skriptą:

macOS / Linux (Terminal):
```bash
git clone https://github.com/Eddogy/expenseflow.git
cd expenseflow
bash paleisk.sh
```

Windows (PowerShell):
```powershell
git clone https://github.com/Eddogy/expenseflow.git
cd expenseflow
powershell -ExecutionPolicy Bypass -File .\paleisk.ps1
```

Skriptas pats sukuria failą `.env` su atsitiktiniais slaptažodžiais, paleidžia konteinerius, sukuria duomenų bazę su
testiniais duomenimis (26 darbuotojai, 28 pardavėjai, 26 projektai, 72 išlaidos) ir parašo **prisijungimo slaptažodį**.
Pirmas paleidimas trunka 5–10 min. (atsisiunčiami atvaizdai), vėlesni – ~1 min.

**3.** Naršyklėje atidarykite **http://localhost:8080** ir prisijunkite (slaptažodis visoms paskyroms – tas, kurį
parašė skriptas; jį rasite ir faile `.env`, eilutėje `DEMO_PASSWORD`):

| Vaidmuo | El. paštas | Ką pabandyti |
|---|---|---|
| Darbuotojas | paulius.jankauskas@expenseflow.lt | „Nauja išlaida“ – užpildyti ir prisegti dokumentą (JPG, PNG, PDF) |
| Vadovas | egle.petrauskiene@expenseflow.lt | „Tvirtinimas“ – patvirtinti arba atmesti išlaidą |
| Direktorius | tomas.kazlauskas@expenseflow.lt | tvirtina vadovų ir buhalterės išlaidas |
| Buhalteris | gabija.zukauskiene@expenseflow.lt | „Visos išlaidos“, „Apmokėjimai“, „Mėnesio ataskaita“ (PDF, CSV) |
| Administratorius | lukas.butkus@expenseflow.lt | „Darbuotojai“, „Paskyros“, „Auditas“ |

Taip pat: **http://localhost:8080/swagger** ir **/scalar** – API aprašas, **/api/v1/health** – būklė („Healthy“).

**Sustabdyti:** `docker compose stop` (duomenys lieka). **Vėl paleisti:** tas pats skriptas.
`docker compose down -v` ištrina duomenų bazę ir prisegtus dokumentus.

**Mac su M procesoriumi (Apple Silicon):** SQL Server išleidžiamas tik x86 procesoriams, todėl Docker Desktop jį
paleidžia per emuliaciją. Docker Desktop → *Settings → General* turi būti įjungta
*„Use Rosetta for x86_64/amd64 emulation on Apple Silicon“* (naujose versijose įjungta iš karto), o *Resources* –
bent 4 GB atminties.

## Testai

```bash
dotnet test --solution ExpenseFlow.slnx          # serveris: reikia .NET 10 SDK ir veikiančio Docker
cd web && npm ci && npm test                    # svetainė: reikia Node.js 22.22 ar naujesnio
cd mobile && npm ci && npm test                 # programėlė
```

Integraciniai serverio testai patys paleidžia laikiną SQL Server konteinerį ir jį ištrina, todėl kūrimo duomenų
bazės neliečia. Tie patys testai automatiškai vykdomi GitHub Actions kiekvienam pakeitimui (`.github/workflows/ci.yml`).

## Mobilioji programėlė (Android)

Paruoštas APK – skiltyje **Releases** (v2.0.0). Jis jungiasi prie serverio internete, nurodyto surinkimo metu.
Kaip surinkti APK su kitu serverio adresu – [`mobile/README.md`](mobile/README.md).

## Aplankai

| Aplankas | Kas jame |
|---|---|
| `src/ExpenseFlow.Api/` | Web API: valdikliai, prisijungimas, saugos nustatymai, `Program.cs` |
| `src/ExpenseFlow.Application/` | Verslo logika: esybės (`Expense` pati saugo savo būsenas), servisai, DTO |
| `src/ExpenseFlow.Infrastructure/` | EF Core, migracijos, testiniai duomenys, dokumentų saugykla, PDF ir CSV |
| `tests/ExpenseFlow.Tests/` | xUnit testai (vienetų ir integraciniai) |
| `web/` | Svetainė (React + TypeScript) |
| `mobile/` | Android programėlė (React Native + Expo) |
| `db/` | SQL schema, testiniai duomenys (`seed_data.json`), gynimo užklausos su JOIN |
| `deploy/` | Paskelbimas internete: Caddy, `docker-compose.prod.yml`, atsarginės kopijos – [`deploy/README.md`](deploy/README.md) |
