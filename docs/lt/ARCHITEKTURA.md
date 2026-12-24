# Kaip veikia ExpenseFlow

[English](../ARCHITECTURE.md) · [Atgal į README](../../README.lt.md)

Tam, kas nori suprasti sistemą per penkiolika minučių: kas vyksta su išlaida, kaip išeina pinigai, kas yra duomenų bazėje, kas ką mato
ir kodėl padaryta būtent taip. `Tokiu šriftu` parašytus vardus rasite kode.

## 1. Išlaidos gyvenimas

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
stateDiagram-v2
  state "Pateikta" as Submitted
  state "Patvirtinta" as Approved
  state "Atmesta" as Rejected
  state "Apmokėta" as Paid
  [*] --> Submitted: darbuotojas pateikia
  Submitted --> Submitted: vadovas klausia, darbuotojas atsako
  Submitted --> Approved: vadovas patvirtina
  Submitted --> Rejected: vadovas atmeta ir parašo kodėl
  Rejected --> Submitted: darbuotojas pataiso
  Approved --> Rejected: buhalteris grąžina taisyti
  Approved --> Paid: bankas patvirtina
  Submitted --> Paid: patvirtinta, mokėta įmonės kortele
  Paid --> [*]
```

Būseną keičia tik [`Expense`](../../src/ExpenseFlow.Application/Entities/Expense.cs) metodai: `Approve`, `Reject`, `SendBack`, `StartTransfer`,
`ConfirmTransfer`. Iš šalies parašyti `Status = Paid` neįmanoma, todėl naujas puslapis ar servisas taisyklės pamiršti negali.

Svarbiausios taisyklės:

- Niekas netvirtina ir neapmoka savo išlaidos.
- Kas patvirtino, tas apmokėti negali. Vienintelė išimtis – direktorius, kuris apmoka buhalterio išlaidą, nes daugiau nėra kam. Autorius ir direktorius vis tiek
  yra du skirtingi žmonės.
- Be dokumento išlaidos patvirtinti negalima. Dienpinigiams jo nereikia: dokumentas yra pats skaičiavimas.
- Bent kartą patvirtinta išlaida netrinama, tik taisoma.
- Pinigams išėjus, niekas nebesikeičia. Grąžinti taisyti galima tik įmonės kortele mokėtą išlaidą, nes ten niekam nieko nepervesta.
- Klausimas nieko neatmeta. Kol jis atviras, eilė darbuotojui, ir prie vadovo darbų ta išlaida neskaičiuojama.

## 2. Kaip išeina pinigai

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
sequenceDiagram
  participant A as Buhalteris
  participant W as Svetainė
  participant S as Serveris
  participant D as Duomenų bazė
  participant B as Bankas
  A->>W: pažymi tris išlaidas, „Mokėti“
  W->>S: išlaidos ir jų versijos
  S->>D: įrašo pavedimą su jo numeriu
  Note over S,D: vienai išlaidai – tik vienas atviras pervedimas
  S->>B: pavedimas ir jo numeris
  B-->>S: puslapio, kuriame patvirtinti, adresas
  W->>B: buhalteris nukreipiamas į banką
  A->>B: patvirtina
  B-->>W: atgal į ExpenseFlow
  W->>S: kuo baigėsi?
  S->>B: klausia paties banko
  B-->>S: apmokėta, atmesta arba dar vykdoma
  S->>D: kiekviena išlaida: apmokėta arba vėl patvirtinta
```

Pavedimas įrašomas **anksčiau**, nei apie jį sužino bankas. Jei vėliau kas nors nutrūks, pavedimas liks ir sakys, kad pinigai galbūt jau pakeliui.

| Kas nutinka | Kas tada vyksta |
|---|---|
| Du buhalteriai tą pačią akimirką spaudžia „Mokėti“ | Duomenų bazė priima vieną pavedimą, kitam pasakoma, kad kažkas suspėjo pirmas |
| Bankas neatsako siunčiant pavedimą | Pavedimas atšaukiamas. Nuorodos patvirtinti niekas negavo, todėl pinigai išeiti negali |
| Buhalteris patvirtina ir uždaro naršyklę | `PaymentStatusWatcher` kas 30 sekundžių klausia banko, kol kiekvienas pavedimas turi atsakymą |
| Kas nors grįžimo adresą įrašo ranka | Nieko. Adresu netikima, klausiama banko |
| Bankas atmeta vieną eilutę iš trijų | Dvi išlaidos apmokėtos, trečia vėl patvirtinta ir rodo priežastį |

Įmonė be ryšio su banku tą patį pavedimą atsisiunčia SEPA failu (`pain.001.001.09`), įkelia į savo banką ir pažymi, kad apmokėta.

Testinis bankas yra atskira programa. Kas įvyks, pasirenkama jo puslapyje, o kiekvienas pasirinkimas yra maža klasė aplanke
[`Scenarios`](../../src/ExpenseFlow.TestBank/Scenarios): apmokėta, neteisinga sąskaita, trūksta pinigų, lėtas, tylintis.

## 3. Kas yra duomenų bazėje

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
erDiagram
  Employee ||--o{ Expense : "pateikia"
  Employee |o--o{ Employee : "vadovauja"
  Employee ||--o{ Project : "vadovauja"
  Project ||--o{ Expense : "tenka"
  Vendor |o--o{ Expense : "pardavė"
  Expense ||--o{ Receipt : "turi"
  Expense ||--o{ Approval : "sprendimai"
  Expense ||--o{ ExpenseMessage : "klausimai"
  Expense ||--o| BusinessTrip : "dienpinigiai"
  Expense ||--o{ BankTransfer : "apmokama"
  PaymentOrder ||--|{ BankTransfer : "sudarytas iš"
  Employee ||--o{ PaymentOrder : "pradeda"
```

Schemoje nėra `Company` (viena eilutė), `AuditLog`, `RefreshToken` ir „ASP.NET Core Identity“ lentelių.
Visa schema – [`db/ExpenseFlow_schema.sql`](../../db/ExpenseFlow_schema.sql).

Kai kurias taisykles saugo ir duomenų bazė, nes dvi užklausos tą pačią akimirką kode gali praeiti tą pačią patikrą:

- vienai išlaidai – vienas atviras pervedimas (unikalus indeksas su sąlyga);
- to paties failo antrą kartą pateikti negalima (`Sha256` unikalus);
- dviem pakeitus tą pačią išlaidą, antrasis sužino, kad „ką tik kažkas pakeitė“ (`RowVersion`).

Pervedimas turi savo vardo ir sąskaitos kopiją. Žmogui pakeitus banką, seni mokėjimai ir toliau rodo, kur pinigai iš tikrųjų nuėjo.

## 4. Kas ką mato

| | Darbuotojas | Vadovas | Buhalteris | Administratorius |
|---|---|---|---|---|
| Savo išlaidos | taip | taip | taip | taip |
| Kitų išlaidos | ne | komandos ir žmonių be vadovo | visos | ne |
| Tvirtina, atmeta, klausia | ne | tų žmonių | ne | ne |
| Apmoka | ne | ne (direktorius apmoka buhalterio) | taip | ne |
| Mėnesio ataskaita | ne | komandos | įmonės, su PDF, CSV ir XML | ne |
| Pardavėjai ir projektai | ne | ne | taip | ne |
| Čekiai | savo | tų žmonių | visi | savo |
| Žmonės, teisės, įmonės duomenys, žurnalas | ne | ne | ne | taip |

Vienas žmogus gali turėti kelias roles. Svetima išlaida atsako `404`, o ne `403`, todėl iš numerio nieko nesužinosi. Administratorius tvarko žmones, bet nemato,
ką jie perka. Visa tai vienoje vietoje – [`ExpenseAccess`](../../src/ExpenseFlow.Application/Services/ServiceHelpers.cs), o atrenka pati duomenų bazė.

## 5. Kaip padalytas kodas

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
flowchart LR
  W["web/<br/>React"] --> A["Api<br/>adresai, prisijungimas, klaidos"]
  M["mobile/<br/>React Native"] --> A
  X["Demo<br/>tas pats serveris naršyklėje"] --> A
  A --> P["Application<br/>taisyklės: esybės ir servisai"]
  A --> I["Infrastructure<br/>duomenų bazė, failai, PDF, bankas, VIES"]
  I --> P
```

`Application` nieko nežino apie „SQL Server“, tinklą ar diską. Joje yra sąsajos, pvz., `IBankGateway`, `IPaymentFile`, `IVatRegistry`, o jas įgyvendina
`Infrastructure`. Todėl tos pačios taisyklės veikia testuose su duomenų baze atmintyje, konteineryje su „SQL Server“ ir lankytojo naršyklėje („WebAssembly“).

`openapi.json` yra sutartis tarp serverio ir abiejų programų. Iš jo sugeneruojami „TypeScript“ tipai, o jei failas ir serveris nesutampa, patikra sustabdo pakeitimą.

## 6. Prisijungimas

Svetainė gauna slapuką, kurio „JavaScript“ neperskaito, o kiekvienas pakeitimas neša dar vieną raktą – apsaugą nuo svetimų svetainių. Programėlė gauna raktą
15 minučių ir kitą jam atnaujinti; antrasis laikomas saugioje telefono saugykloje ir veikia vieną kartą.

Su paskyra, kurią įmonė jau turi („Microsoft“, „Google“), telefonas eina per savo naršyklę:

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
sequenceDiagram
  participant P as Programėlė
  participant B as Telefono naršyklė
  participant S as Serveris
  participant C as Įmonės paskyros
  P->>P: sugalvoja paslaptį ir pasilaiko
  P->>B: atidaro prisijungimą su paslapties maiša
  B->>S: pradžia
  S->>C: kas šis žmogus?
  C-->>S: paskyra, patvirtinta
  S-->>B: expenseflow://sign-in su kodu vienai minutei
  B-->>P: atidaro programėlę
  P->>S: kodas ir paslaptis
  S-->>P: programėlės raktai
```

Nuorodą `expenseflow://` gali pagauti ir kita programėlė, bet be paslapties kodas nieko vertas (PKCE).
Įleidžiami tik žmonės iš įmonės sąrašo, o el. paštu tikima tik tada, kai jį patvirtino paskyrų tarnyba.

## 7. Be ryšio ir be perkrovimo

- **Telefone** nauja išlaida su nuotrauka palaukia faile ir išsiunčiama, kai atsiranda ryšys. Jei serveris ją įrašė, bet atsakymas dingo, antras bandymas
  atpažįstamas iš pardavėjo ir dokumento numerio, todėl dviejų niekada nebūna.
- **Svetainėje** naršyklė laiko vieną atvirą ryšį, o serveris juo pasako tik „kažkas pasikeitė“: be numerių ir vardų. Tada puslapis įprastai, su įprastomis
  teisėmis paprašo sąrašo. Vadovo atidaryta išlaida pati nesikeičia: kitaip jis patvirtintų ne tą sumą, kurią perskaitė.

## 8. Kodėl taip

| Sprendimas | Kodėl | Kiek tai kainuoja |
|---|---|---|
| Vienas serveris ir viena duomenų bazė, o ne daug mažų servisų | 20–50 žmonių įmonėje nėra kam prižiūrėti dešimties programų | Augama didesniu kompiuteriu, o ne jų skaičiumi |
| Taisyklės pačioje esybėje (`Expense`), ne puslapiuose | Viena vieta skaityti ir tikrinti, aplink neapeisi | Klasė ilga |
| Paskutinį žodį dėl PVM ir dienpinigių taria serveris | Įstatymai keičiasi, o svetainė ir programėlė turi sakyti tą patį | PVM užuomina rodoma dar rašant, todėl tas mažas skaičiavimas yra ir svetainėje, ir programėlėje, su savo testais |
| Čekį perskaito telefonas | Nuotraukos neišeina iš įmonės, ir tai nieko nekainuoja | Skaito prasčiau nei mokama tarnyba, todėl žmogus visada patikrina |
| Demonstracija – tikras serveris, surinktas į „WebAssembly“ | Su sugalvotais atsakymais būtų dvi taisyklių kopijos, ir jos išsiskirtų | Apie 12 MB atsisiuntimo, PDF ten nėra |
| Po „?“ – paruošti klausimai ir atsakymai, o ne pokalbis su DI | Nekainuoja, nieko niekur nesiunčia ir negali sugalvoti taisyklės | Atsakymus kažkas turi parašyti |
| Nėra eilių, „GraphQL“ ir podėlio serverio | Matavimai jų neprašo | Atsirastų kartu su keliais serveriais |

## 9. Saugumas

Grėsmė, kas nuo jos saugo, ir testas, kuris tai įrodo. Testai – `tests/ExpenseFlow.Tests`.

| Grėsmė | Apsauga | Testas |
|---|---|---|
| Neprisijungęs žmogus bando kiekvieną adresą | Viskas uždaryta, kol sąmoningai neatidaryta; adresų sąrašą testas perskaito iš paties serverio | `Stranger_GetsNowhereElse` |
| Svetima svetainė siunčia užklausą jūsų naršykle | Antras raktas, kurio ji neperskaito | `BreakInTests` |
| Darbuotojas adrese pakeičia numerį | Tikrinama teisė į tą įrašą, atsakymas – 404 | `OtherEmployeesExpense_Returns404` |
| Spėliojami slaptažodžiai | Po penkių klaidų paskyra užrakinama 15 minučių, bandymai ribojami | `Login_After5WrongPasswords_AccountIsLocked_EvenWithCorrectPassword` |
| Pavogtas programėlės raktas | Atnaujinamas vieną kartą; panaudojus antrą, uždaromos visos to žmogaus sesijos | `Refresh_Rotates_AndReuseAfterSuccessorIsUsedRevokesAllSessions` |
| Vietoj čekio siunčiamas puslapis ar programa | Tipas nustatomas iš turinio, ne iš vardo | `Add_HtmlRenamedToPng_Throws` |
| Nuotrauka išduoda, kur žmogus buvo | Vieta, laikas ir telefonas iš failo pašalinami | `Jpeg_LocationAndComments_AreRemoved_PictureStays` |
| Mažas paveikslas išsipakuoja į gigabaitus | Pirma perskaitomas dydis, per didelis neatidaromas | `SmallFileWithAnEnormousPicture_IsNotUnpacked` |
| CSV faile paslėpta formulė | Įrašoma kaip tekstas | `Csv_NeutralizesFormulaInjection` |
| Tuščią sistemą užima pirmas lankytojas | Pirmas puslapis prašo kodo iš serverio žurnalo | `SystemInUse_CannotBeSetUpAgain` |

Ko nėra: antro žingsnio (2FA) jungiantis slaptažodžiu. Nepriklausomas specialistas sistemos netikrino.

## 10. Ribos

- Vienas serveris. Gyvi pranešimai ir vienos minutės kodai laikomi jo atmintyje.
- Tik Lietuvos taisyklės: PVM, dienpinigiai ir kasos kvitų ribos.
- Viena valiuta – euras.
- Nebandyta su tikru banku, tikra „Microsoft“ ar „Google“ įmone ir „iPhone“ telefonu.
