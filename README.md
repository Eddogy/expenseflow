# ExpenseFlow

Darbuotojų išlaidų apskaitos ir tvirtinimo sistema mažai įmonei (20–50 darbuotojų): svetainė, serveris (API) ir
Android programėlė. Kursinis projektas, Kauno kolegija, Programų sistemos, 2026 m. **Būsena: baigta, versija 2.0.0.**

## About

ExpenseFlow is an expense tracking and approval system for a small company (20–50 people): employees submit expenses
with receipts, managers approve or reject them, accountants pay and report. A study project at Kauno kolegija, 2026.

- **One REST API, two clients:** ASP.NET Core Web API (.NET 10, EF Core, SQL Server), a React + TypeScript web app and
  an Android app (React Native + Expo) with on-device receipt recognition (ML Kit).
- **Tests:** xUnit with Testcontainers, Vitest, Jest, and Playwright (run locally).
- **CI and Docker:** GitHub Actions builds, lints and tests every change; the system runs as three containers.
- **Run it:** with Docker Desktop, run `paleisk.sh` (macOS/Linux) or `paleisk.ps1` (Windows), then open
  http://localhost:8080. Exact commands are below; the UI and the rest of this README are in Lithuanian.

## Highlights

- **Business rules live in the domain:** an expense changes state only through its own methods.
- **Secure by default:** endpoints require sign-in; cookie + CSRF token for the web, JWT for the app; rate-limited login.
- **No silent overwrites:** approvals use optimistic concurrency (`RowVersion`).
- **Safe uploads:** file type is checked by content, not by extension.
- **Tested against a real database:** integration tests start SQL Server in a container.

## Ekranai

| Svetainė: vadovo tvirtinimo eilė | Svetainė: apmokėjimai |
|---|---|
| ![Tvirtinimo eilė su įspėjimais](docs/screenshots/web-tvirtinimas.png) | ![Apmokėjimų sąrašas](docs/screenshots/web-apmokejimai.png) |
| **Programėlė: nauja išlaida** | **Programėlė: išlaidos peržiūra** |
| ![Naujos išlaidos forma telefone](docs/screenshots/android-nauja-islaida.png) | ![Išlaidos duomenys ir eiga telefone](docs/screenshots/android-perziura.png) |

Ekranuose – išgalvoti demonstraciniai duomenys.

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

Skiltyje **Releases** yra du APK:

- [**v2.1.0-be-serverio**](https://github.com/Eddogy/expenseflow/releases/tag/v2.1.0-be-serverio) – veikia be serverio: duomenys saugomi telefone (AsyncStorage). Kodas – šakoje
  [`mobilioji-be-serverio`](https://github.com/Eddogy/expenseflow/tree/mobilioji-be-serverio).
- **v2.0.0** – dirba su serveriu, bet surinktas su demonstraciniu serveriu, kuris jau išjungtas. Norint naudoti su savo
  serveriu, APK reikia surinkti iš naujo – [`mobile/README.md`](mobile/README.md).

## Aplankai

| Aplankas | Kas jame |
|---|---|
| `src/ExpenseFlow.Api/` | Web API: valdikliai, prisijungimas, saugos nustatymai, `Program.cs` |
| `src/ExpenseFlow.Application/` | Verslo logika: esybės (`Expense` pati saugo savo būsenas), servisai, DTO |
| `src/ExpenseFlow.Infrastructure/` | EF Core, migracijos, testiniai duomenys, dokumentų saugykla, PDF ir CSV |
| `tests/ExpenseFlow.Tests/` | xUnit testai (vienetų ir integraciniai) |
| `web/` | Svetainė (React + TypeScript) |
| `mobile/` | Android programėlė (React Native + Expo) |
| `db/` | SQL schema, testiniai duomenys (`seed_data.json`), užklausų su JOIN pavyzdžiai |
| `deploy/` | Paskelbimas internete: Caddy, `docker-compose.prod.yml`, atsarginės kopijos – [`deploy/README.md`](deploy/README.md) |
