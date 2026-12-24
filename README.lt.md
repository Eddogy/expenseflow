# ExpenseFlow

[English](README.md) | [Pažiūrėti filmą](https://eddogy.github.io/expenseflow/film-lt.mp4) | [Atidaryti demonstraciją](https://eddogy.github.io/expenseflow/) | [Išbandyti](#kaip-išbandyti) | [Kaip tai veikia](docs/lt/ARCHITEKTURA.md) | [Kas sugedo ir kaip pataisyta](#kas-sugedo-ir-kaip-pataisyta)

<a href="https://eddogy.github.io/expenseflow/film-lt.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/v3/lt/cover.jpg">
    <img src="docs/screenshots/v3/lt/film.webp" alt="Čekis tampa išlaida, vadovė ją patvirtina, buhalterija apmoka" width="100%">
  </picture>
</a>

**Filmas su garsu** (57 sek.): **[lietuviškai](https://eddogy.github.io/expenseflow/film-lt.mp4)** | **[English](https://eddogy.github.io/expenseflow/film.mp4)**. Arba **[išbandykite patys](https://eddogy.github.io/expenseflow/)**.

Mažos įmonės darbuotojas nufotografuoja čekį, vadovas patvirtina, buhalterija grąžina pinigus. Svetainė ir „Android“ programėlė su vienu serveriu.
Veikia pačios įmonės kompiuteryje, nieko nekainuoja, čekiai niekam kitam nesiunčiami.

![Vadovė sprendžia dėl išlaidos: čekis šalia duomenų](docs/screenshots/v3/lt/approvals.png)

| Pinigų grąžinimas | Mėnuo buhalterijai |
|---|---|
| ![Pažymėtos trys išlaidos, pavedime matyti, kas kiek gaus](docs/screenshots/v3/lt/payments.png) | ![Mėnesio ataskaita su negrįžusiu PVM](docs/screenshots/v3/month.png) |

![Programėlė: kiek įmonė skolinga, iš čekio nuotraukos užpildyta išlaida, įspėjimas dėl PVM ir kelionės dienpinigiai](docs/screenshots/v3/lt/phones.png)

**Kieno tai darbas.** 2.0 versija buvo mano trečio semestro kursinis (Programų sistemos, Kauno kolegija, 2026 m. ruduo). Po įvertinimo tęsiau savo noru,
ir 3.0 – jau mano paties projektas. **Didžiąją dalį kodo parašė DI** („Claude Code“). Aš planavau sistemą, sprendžiau, kaip ji turi elgtis, ir išbandžiau
ją kiekvieno naudotojo akimis. Galiu paaiškinti, kodėl ji veikia taip, o ne kitaip.

## Kaip išbandyti

**Iš karto naršyklėje:** [eddogy.github.io/expenseflow](https://eddogy.github.io/expenseflow/). Pasirinkite, kas esate, ir pradėkite. Pačiame puslapyje veikia tas pats C#
serveris („WebAssembly“, apie 12 MB), todėl niekas neiškeliauja iš jūsų kompiuterio, o atnaujinus puslapį viskas prasideda iš naujo.

**Visa sistema savo kompiuteryje.** Reikia tik [„Docker Desktop“](https://www.docker.com/products/docker-desktop/) ir „git“.

```bash
git clone https://github.com/Eddogy/expenseflow.git
cd expenseflow
bash start.sh                                              # macOS, Linux
powershell -ExecutionPolicy Bypass -File .\start.ps1       # Windows
```

Pirmas paleidimas trunka 5–10 min., vėlesni – apie minutę. Skriptas parašo **slaptažodį** (jis yra ir faile `.env`, eilutėje `DEMO_PASSWORD`).
Atidarykite **http://localhost:8080** ir prisijunkite. Kalba keičiama viršuje paspaudus savo vardą.

| Rolė | El. paštas | Ką pažiūrėti |
|---|---|---|
| Darbuotojas | `paulius.jankauskas@logitera.lt` | Nauja išlaida, dienpinigiai, „?“ viršuje |
| Vadovė | `egle.petrauskiene@logitera.lt` | Tvirtinimas: čekis šalia duomenų, įspėjimai, „Klausti“ užuot atmetus |
| Buhalterė | `gabija.zukauskiene@logitera.lt` | Apmokėjimai per testinį banką, mėnesio ataskaita, prarastas PVM |
| Administratorius | `lukas.butkus@logitera.lt` | Žmonės, kvietimai, įmonės duomenys, veiksmų žurnalas |
| Direktorius | `tomas.kazlauskas@logitera.lt` | Tvirtina ir apmoka buhalterės išlaidas |

**Visas kelias per penkis žingsnius**

1. Kaip darbuotojas spauskite „Nauja išlaida“ ir pridėkite failą iš [`docs/sample-receipts`](docs/sample-receipts). Forma iškart pasako, ar PVM grįš ir ko paprašyti pardavėjo.
   (Senesnės nei 90 dienų išlaidos nepriimamos; jei pavyzdys per senas, įrašykite šiandienos datą.)
2. Kaip vadovė atidarykite „Tvirtinimas“ ir patvirtinkite. Jei abu prisijungę dviejose naršyklėse, išlaida vadovės ekrane atsiranda pati.
3. Kaip buhalterė atidarykite „Apmokėjimai“, pažymėkite išlaidą ir mokėkite. Atsidaro **testinio banko** puslapis, kuriame pasirenkate, kas įvyks:
   apmokėta, neteisinga sąskaita, trūksta pinigų, bankas lėtas arba neatsako.
4. Atidarykite „Mėnesio ataskaita“ ir atsisiųskite PDF, CSV arba XML.
5. Vėl kaip darbuotojas: pinigai grąžinti, o eiga rodo, kas ir kada ką padarė. „Atsisiųsti PDF“ viską kartu su čekiu sudeda į vieną failą.

Serverio API aprašas: http://localhost:8080/scalar.
„Mac“ su „Apple Silicon“: „Docker Desktop“ nustatymuose (*Settings → General*) įjunkite „Rosetta“ ir skirkite bent 4 GB atminties.

**Savo įmonei, tuščia:** `start.ps1 -Company` (arba `start.sh --company`) → http://localhost:8090. Trumpas vedlys paklausia įmonės ir jos sąskaitos,
priima iš „Excel“ nukopijuotą žmonių sąrašą ir paruošia jiems kvietimus.

**„Android“ programėlė:** [atsisiųsti APK](https://github.com/Eddogy/expenseflow/releases/latest) („Android 7“ ar naujesnis) arba [surinkti pačiam](mobile/README.md). Ji jungiasi prie jūsų
serverio, todėl pirmą kartą atidaryta paklausia adreso: telefone tame pačiame „Wi-Fi“ – `http://<šio kompiuterio adresas>:8080`, prieš tai `.env` faile įrašius
`WEB_BIND` (žr. [`.env.example`](.env.example)), emuliatoriuje – `http://10.0.2.2:8080`.

## Ką ji moka

| Kam | |
|---|---|
| Darbuotojui | Telefonas perskaito čekį ir užpildo formą, net ir be ryšio. Dar prieš pateikiant aišku, ar įmonė atgaus PVM ir ko paprašyti pardavėjo, jei ne. Dienpinigiai suskaičiuojami pagal oficialius dydžius. |
| Vadovui | Čekis yra šalia duomenų, su įspėjimais dėl dublikatų ir biudžeto. Galima paklausti išlaidos neatmetus, o darbuotojas gali priminti pamiršusiam vadovui. |
| Buhalterei | Daug žmonių apmokama vienu pavedimu, per banką arba SEPA failu. Mėnuo į apskaitos programą išeina PDF, CSV arba XML failu, o ataskaita parodo, kiek PVM negrįžo ir kodėl. |
| Įmonei | Prisijungiama paskyra, kurią žmogus jau turi („OpenID Connect“). Pardavėjas randamas pagal PVM kodą ES registre (VIES). Įmonės kortele mokėta išlaida tvirtinama, bet niekam nieko grąžinti nereikia. |

Viskas lietuviškai ir angliškai, šviesiam ir tamsiam ekranui, nuo mažo telefono iki plataus monitoriaus.

## Kaip sudaryta

[Kaip veikia ExpenseFlow](docs/lt/ARCHITEKTURA.md) paaiškina schemomis: išlaidos gyvenimas, kaip išeina pinigai, duomenų bazė, kas ką mato, kur sistema veikia
ir kodėl padaryta būtent taip. Tas pats spausdinti ar siųsti: [ExpenseFlow.pdf](docs/lt/ExpenseFlow.pdf).

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
flowchart LR
  W["Svetainė<br/>React, TypeScript"] -->|slapukas ir CSRF žetonas| A
  M["„Android“ programėlė<br/>React Native, Expo"] -->|JWT| A
  A["Serveris (API)<br/>ASP.NET Core, .NET 10"] --> D[("SQL Server 2025")]
  A --> F["Čekių failai"]
  A -->|mokėjimo pavedimas| B["Testinis bankas"]
  A -->|OpenID Connect| I["Testinės įmonės paskyros"]
  A --> V["VIES, ES PVM registras"]
```

| Dalis | Technologija | Kodėl |
|---|---|---|
| Serveris | C# 14, ASP.NET Core, EF Core, Identity | Tos pačios taisyklės svetainei, telefonui ir demonstracijai |
| Svetainė | React 19, TypeScript, Vite, TanStack Query | API tipai sugeneruojami iš OpenAPI aprašo, todėl serverio pakeitimas sustabdo surinkimą, o ne sugadina ekraną |
| „Android“ | React Native, Expo, ML Kit | Ta pati kalba kaip svetainėje; čekis perskaitomas be serverio |
| Demonstracija | Tas pats C# serveris, surinktas į WebAssembly | Lankytojas gali išbandyti be jokio serverio |
| Patikros | xUnit, Testcontainers, Vitest, Jest, Playwright, axe, gitleaks | Kiekvienam pakeitimui |

Kodas, kurį verta atsidaryti pirmiausia:

- [`Expense.cs`](src/ExpenseFlow.Application/Entities/Expense.cs): išlaidos būsena keičiama tik jos pačios metodais, todėl taisyklės praleisti neįmanoma.
- [`PaymentOrderService.cs`](src/ExpenseFlow.Application/Services/PaymentOrderService.cs): pavedimas įrašomas anksčiau, nei apie jį sužino bankas, todėl dingęs atsakymas nereiškia mokėjimo du kartus.
- [`VatCalculator.cs`](src/ExpenseFlow.Application/Common/VatCalculator.cs): kada PVM grįžta ir kodėl ne.
- [`BreakInTests.cs`](tests/ExpenseFlow.Tests/Integration/BreakInTests.cs): testas, kuris perskaito visų serverio adresų sąrašą ir į kiekvieną pasibeldžia kaip svetimas.
- [`Scenarios`](src/ExpenseFlow.TestBank/Scenarios): testinis bankas – po mažą klasę kiekvienam dalykui, kuris gali nepavykti.

## Taisyklės ir jas saugantys testai

| Taisyklė | Testas |
|---|---|
| Niekas netvirtina ir neapmoka savo išlaidos | `ExpenseTests.Approve_OwnExpense_Throws`, `PaymentTests.MarkPaid_OwnExpense_Throws` |
| Kas patvirtino, tas negali apmokėti | `PaymentTests.MarkPaid_ByTheApprover_Throws` |
| Du vadovai tvirtina tą pačią akimirką: pavyksta vienam | `ExpenseApiTests.Approve_TwoManagersAtTheSameTime_OnlyOneSucceeds` |
| Šeši paspaudimai „Mokėti“ – vienas pavedimas | `BankPaymentApiTests.SixClicksAtTheSameTime_OneOrder` |
| Bankas neatsakė: niekas nedingsta ir nesumokama du kartus | `PaymentOrderTests.Check_BankIsSilent_NothingIsLost` |
| Puslapis, pervadintas į `.png`, čekiu nepriimamas | `ReceiptServiceTests.Add_HtmlRenamedToPng_Throws` |
| Iš nuotraukos pašalinama vieta, kur ji daryta | `PhotoMetadataTests.Jpeg_LocationAndComments_AreRemoved_PictureStays` |
| Visi serverio adresai uždaryti, išskyrus surašytus | `BreakInTests.Stranger_GetsNowhereElse` |

| Testai | Kiek | Kaip paleisti |
|---|---|---|
| Serveris: taisyklės ir servisai | 552 | `dotnet test --project tests/ExpenseFlow.Tests --filter-not-trait "Category=Integration"` |
| Serveris su tikru „SQL Server“ konteineryje | 100 | tas pats su `--filter-trait "Category=Integration"`, reikia „Docker“ |
| Svetainė | 245 | `cd web && npm ci && npm test` |
| „Android“ | 164 | `cd mobile && npm ci && npm test` |
| Visa sistema naršyklėje, kartu su prieinamumo patikra | 49 | `cd web && npm run e2e`, reikia „Docker“ |
| Demonstracija be serverio | 9 | `cd web && npm run build:demo && npm run e2e:demo` |

Serveris atsako per 4–9 ms. Kai bazėje 10 000 išlaidų, sąrašai atsidaro per pusę sekundės ar greičiau; ilgiausiai, apie 2,5 s, trunka mėnesio
su 6 000 išlaidų PDF. Lėtame telefone su lėtu 4G jau po 1,2 s yra į ką žiūrėti ([visi matavimai](docs/lt/ARCHITEKTURA.md#13-ar-greita), vienas nešiojamasis
kompiuteris, vienas naudotojas).

## Kas sugedo ir kaip pataisyta

- **Pinigus buvo galima sumokėti du kartus.** 2.0 versija išsiųsdavo mokėjimą ir tik tada jį įrašydavo. Nutrūkus ryšiui, išlaida likdavo „neapmokėta“.
  Dabar pavedimas pirmiausia įrašomas ir turi savo numerį, o bankas tą patį numerį apmoka vieną kartą.
- **Čekio skaitymas veikė kuriant, o išleistoje programėlėje – ne.** Galutinis surinkimas išmeta nenaudojamą kodą ir kartu išmetė dalį „ML Kit“.
  Nuo tada emuliatoriuje bandoma pati galutinė versija.
- **2022 m. „Firefox“ lūždavo puslapis.** Viskas buvo tikrinta tik naujose naršyklėse. Dabar tikrinami ir 2022 m. varikliai, o naujesnės funkcijos sustabdo surinkimą.

Daugiau DI klaidų kuriant 3 versiją ir kaip jos rastos: [`docs/DI_KLAIDOS.md`](docs/DI_KLAIDOS.md).

## Ko nėra

- Neprijungtas tikras bankas: tam reikia licencijos arba mokamo tarpininko. SEPA failas sudarytas pagal dviejų bankų viešus aprašus, bet jokiam bankui dar neduotas.
- Prisijungimas įmonės paskyra išbandytas tik su testine tarnyba, ne su tikra „Microsoft“ ar „Google“ įmone.
- „iPhone“ versijos nėra, o „Android“ programėlė bandyta emuliatoriuose („Android“ 7 ir 17), ne daugelyje tikrų telefonų.
- Apskaitos programos priima CSV arba XML failą; tiesioginio ryšio nėra su jokia.

**Jei ji būtų siūloma įmonėms**, kiti žingsniai būtų ryšys su banku, čekiai el. paštu ir tiesioginis ryšys su apskaitos programa.
Kiekvienam reikia sutarties arba nuolat veikiančio serverio, todėl tai idėjos, o ne pažadai.

## Aplankai

Serveris ir testinės tarnybos yra `src/`, svetainė – `web/`, „Android“ programėlė – `mobile/`. Serverio testai – `tests/`, schema ir pavyzdiniai duomenys –
`db/`, o kaip paleisti serveryje, aprašyta `deploy/`.

Visi žmonės, įmonės ir čekiai čia išgalvoti.
