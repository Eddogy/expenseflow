# ExpenseFlow

[English](README.md)

Darbuotojų išlaidų apskaita ir tvirtinimas mažai įmonei (20–50 žmonių). Darbuotojas nufotografuoja čekį, vadovas patvirtina,
buhalteris apmoka ir atsisiunčia mėnesio ataskaitą. Vienas serveris, svetainė ir „Android“ programėlė.

**2.0 versija, kurią čia matote, buvo mano trečio semestro kursinis** (Programų sistemos, Kauno kolegija, 2026 m. ruduo).
Jis jau įvertintas. 3 versiją kuriu savo noru, nebe studijoms: noriu turėti savo projektą, kurį būtų malonu parodyti.

**Didžiąją dalį kodo parašė DI** („Claude Code“). Aš planavau sistemą, sprendžiau, kaip ji turi elgtis,
peržiūrėjau rezultatą ir išbandžiau ją kiekvieno naudotojo akimis.

| Vadovas: tvirtinimo eilė | Buhalteris: apmokėjimai |
|---|---|
| ![Tvirtinimo eilė su įspėjimais](docs/screenshots/web-tvirtinimas.png) | ![Išlaidos, laukiančios apmokėjimo](docs/screenshots/web-apmokejimai.png) |
| **„Android“: nauja išlaida** | **„Android“: išlaidos peržiūra** |
| ![Naujos išlaidos forma telefone](docs/screenshots/android-nauja-islaida.png) | ![Išlaidos duomenys ir eiga telefone](docs/screenshots/android-perziura.png) |

Žmonės ir sumos ekranuose išgalvoti.

## Kaip išbandyti

Reikia tik [„Docker Desktop“](https://www.docker.com/products/docker-desktop/) ir „git“.

```bash
git clone https://github.com/Eddogy/expenseflow.git
cd expenseflow
bash paleisk.sh                                              # macOS, Linux
powershell -ExecutionPolicy Bypass -File .\paleisk.ps1       # Windows
```

Skriptas sukuria atsitiktinius slaptažodžius, paleidžia tris konteinerius, įkelia pavyzdinius duomenis ir parašo **prisijungimo slaptažodį**.
Pirmas paleidimas trunka 5–10 min., nes atsisiunčiami atvaizdai, vėlesni – apie minutę.

Atidarykite **http://localhost:8080**. Visų paskyrų slaptažodis tas pats, kurį parašė skriptas
(jis yra ir faile `.env`, eilutėje `DEMO_PASSWORD`).

| Vaidmuo | El. paštas | Ką pažiūrėti |
|---|---|---|
| Darbuotojas | `paulius.jankauskas@expenseflow.lt` | Pateikti išlaidą, prisegti čekį |
| Vadovė | `egle.petrauskiene@expenseflow.lt` | Patvirtinti ar atmesti, pamatyti įspėjimus |
| Buhalterė | `gabija.zukauskiene@expenseflow.lt` | Apmokėti, mėnesio ataskaita PDF ir CSV |
| Administratorius | `lukas.butkus@expenseflow.lt` | Darbuotojai, paskyros, veiksmų žurnalas |
| Direktorius | `tomas.kazlauskas@expenseflow.lt` | Tvirtina vadovų ir buhalterės išlaidas |

**Visas kelias per penkis žingsnius**

1. Prisijunkite kaip darbuotojas, spauskite „Nauja išlaida“, užpildykite formą ir prisekite failą iš
   [`docs/sample-receipts`](docs/sample-receipts). Senesnės nei 90 dienų išlaidos nepriimamos, tad jei pavyzdžio data per sena, įrašykite šiandienos.
2. Prisijunkite kaip vadovė, atidarykite „Tvirtinimas“ ir patvirtinkite išlaidą.
3. Prisijunkite kaip buhalterė, atidarykite „Apmokėjimai“, pažymėkite išlaidą ir apmokėkite. Bankas imituojamas, pinigai nejuda.
4. Atidarykite „Mėnesio ataskaita“ ir atsisiųskite PDF.
5. Vėl prisijunkite kaip darbuotojas: išlaida apmokėta, o jos istorija rodo, kas ir kada ką padarė.

Serverio aprašas: http://localhost:8080/swagger ir http://localhost:8080/scalar.

**„Android“:** programėlė, kuriai serverio nereikia, yra
[leidime v2.1.0](https://github.com/Eddogy/expenseflow/releases/tag/v2.1.0-be-serverio). Duomenys laikomi telefone.
v2.0.0 programėlė buvo skirta demonstraciniam serveriui, kuris jau išjungtas.

**Sustabdyti:** `docker compose stop`. **„Mac“ su „Apple Silicon“:** SQL Server šiems procesoriams neišleidžiamas, todėl
„Docker Desktop“ įjunkite „Rosetta“ (*Settings → General*) ir skirkite bent 4 GB atminties.

## Kaip sudaryta

```mermaid
flowchart LR
  W["Svetainė<br/>React, TypeScript"] -->|slapukas ir CSRF žetonas| A
  M["Android programėlė<br/>React Native, Expo"] -->|JWT| A
  A["Serveris<br/>ASP.NET Core, .NET 10"] --> D[("SQL Server 2025")]
  A --> F["Čekių failai"]
  A --> B["Bankas, imituotas"]
```

| Dalis | Technologija | Kodėl |
|---|---|---|
| Serveris | C# 14, ASP.NET Core, EF Core, Identity | Tos pačios taisyklės svetainei ir programėlei |
| Svetainė | React 19, TypeScript, Vite, TanStack Query | Duomenų tipai sugeneruojami iš serverio aprašo, ne rašomi ranka |
| Programėlė | React Native, Expo, ML Kit | Čekis atpažįstamas telefone, nuotrauka keliauja tik į įmonės serverį |
| Duomenų bazė | SQL Server 2025 | Kurso reikalavimas |
| Paleidimas ir patikros | Docker Compose, GitHub Actions | Visur tie patys trys konteineriai |

Nuo ko pradėti skaityti kodą:

- [`Expense.cs`](src/ExpenseFlow.Application/Entities/Expense.cs): išlaidos būseną keičia tik jos pačios metodai, todėl taisyklės neapeisi.
- [`ExpenseService.cs`](src/ExpenseFlow.Application/Services/ExpenseService.cs): teisės, dublikato patikra ir žurnalo įrašas vienoje transakcijoje.
- [`PaymentService.cs`](src/ExpenseFlow.Application/Services/PaymentService.cs): kas kam gali apmokėti ir kelių išlaidų mokėjimas iškart.
- [`ExpenseForm.tsx`](web/src/features/expenses/ExpenseForm.tsx): forma, kuri serverio klaidas parodo prie reikiamo lauko.

## Taisyklės ir jas saugantys testai

| Taisyklė | Testas |
|---|---|
| Niekas netvirtina ir neapmoka savo išlaidos | `ExpenseTests.Approve_OwnExpense_Throws`, `PaymentTests.MarkPaid_OwnExpense_Throws` |
| Kas patvirtino, tas nebeapmoka | `PaymentTests.MarkPaid_ByTheApprover_Throws` |
| Du vadovai tvirtina vienu metu: pavyksta vienam | `ExpenseApiTests.Approve_TwoManagersAtTheSameTime_OnlyOneSucceeds` |
| To paties čekio failo antrą kartą nepanaudosi | `ReceiptServiceTests.Add_SameFileTwice_Conflict` |
| Į `.png` pervadintas tinklalapis čekiu nelaikomas | `ReceiptServiceTests.Add_HtmlRenamedToPng_Throws` |
| Kolegos išlaida atrodo taip, lyg jos nebūtų | `ExpenseReadTests.Get_ColleaguesExpense_IsNotFound` |
| PVM atskaitomas tik pagal PVM sąskaitą faktūrą | `ReportServiceTests.Monthly_DeductibleVat_OnlyForVatInvoices` |

| Testai | Kiek | Kaip paleisti |
|---|---|---|
| Serverio, vienetų | 280 | `dotnet test --solution ExpenseFlow.slnx` |
| Serverio, su tikru SQL Server konteineryje | 53 | ta pati komanda, reikia „Docker“ |
| Svetainės | 148 | `cd web && npm ci && npm test` |
| Programėlės | 63 | `cd mobile && npm ci && npm test` |

Kai bazėje 10 000 išlaidų, visos matuotos užklausos telpa į joms skirtą laiką. Lėčiausia, mėnesio PDF, truko 3,2 s iš leidžiamų 10 s
(matuota savame kompiuteryje, vienas naudotojas).

## Kas sugedo ir kaip pataisyta

- **Čekio atpažinimas veikė kuriant, o išleistoje programėlėje – ne.** Surenkant galutinę versiją išmetamas nenaudojamas kodas, kartu
  buvo išmesta ir dalis „ML Kit“. Pridėtos taisyklės, ko neišmesti. Nuo tada galutinė versija prieš paskelbiant išbandoma įrenginyje.
- **Buhalterės išlaidų niekas negalėjo apmokėti.** Jas tvirtina direktorius, o kas patvirtino, tas nebeapmoka, tad apmokėti nebuvo kam.
  Dabar direktorius gali abu veiksmus, bet tik buhalterės išlaidoms.

## Ko trūksta

- Bankas imituojamas ir visada sutinka. 3 versijoje bus bandomasis bankas, kuris gali ir atsisakyti, ir delsti, ir neatsakyti.
- Pavedimas išsiunčiamas prieš jį įrašant. Su imituotu banku tai nepavojinga, su tikru būtų galima sumokėti du kartus. Taisoma 3 versijoje.
- Sąsaja ir kodo komentarai tik lietuviški.
- Demonstracijos internete nėra: serveris veikė už studentišką kreditą, kuris baigėsi.
- „Android“ programėlė pasirašyta kūrėjo raktu. „iPhone“ versijos nėra.

## Aplankai

`src/` serveris, taisyklės, duomenų bazė · `web/` svetainė · `mobile/` programėlė · `tests/` serverio testai ·
`db/` schema ir pavyzdiniai duomenys · `deploy/` paleidimas serveryje
