# ExpenseFlow

<p align="center">
<a href="https://eddogy.github.io/expenseflow/">
  <img src="docs/screenshots/v3/lt/cover.jpg" alt="ExpenseFlow: čekį – į telefoną, pinigus – į kišenę" width="100%">
</a>
</p>

<p align="center">
  <a href="https://eddogy.github.io/expenseflow/"><img src="docs/screenshots/v3/lt/buttons/demonstration.png" alt="Atidaryti demonstraciją" height="46"></a>&nbsp;
  <a href="https://eddogy.github.io/expenseflow/film-lt.mp4"><img src="docs/screenshots/v3/lt/buttons/film.png" alt="Filmas su garsu" height="46"></a>&nbsp;
  <a href="https://github.com/Eddogy/expenseflow/releases/latest"><img src="docs/screenshots/v3/lt/buttons/android.png" alt="„Android“ programėlė" height="46"></a>
</p>
<p align="center">
  Nereikia nei registruotis, nei mokėti. <a href="#kaip-veikia-demonstracija">Kaip veikia demonstracija</a>. <a href="README.md">English</a>
</p>

**Trečio semestro kursinis projektas** (Programų sistemos, Kauno kolegija, 2026 m.). Po įvertinimo toliau jį tobulinau savo noru: tai 3 versija.

Darbuotojas už degalus sumoka savo pinigais. Čekis mėnesį guli piniginėje, vadovas jo ieško pašte, o buhalterija viską perrašo iš naujo.
**ExpenseFlow** nuima tai nuo mažos įmonės: darbuotojas nufotografuoja čekį, vadovas patvirtina, buhalterija grąžina pinigus.

## Visa sistema per minutę

<a href="https://eddogy.github.io/expenseflow/film-lt.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/v3/lt/approvals.webp">
    <img src="docs/screenshots/v3/lt/film.webp" alt="Čekis tampa išlaida, vadovė ją patvirtina, buhalterija apmoka" width="100%">
  </picture>
</a>

Filmas su garsu, 57 sekundės: **[lietuviškai](https://eddogy.github.io/expenseflow/film-lt.mp4)** arba **[angliškai](https://eddogy.github.io/expenseflow/film.mp4)**.

## Čekį perskaito telefonas

Parduotuvė, data, suma ir PVM užpildomi iš nuotraukos, net ir be ryšio. Dar prieš pateikiant aišku, ar įmonė atgaus PVM ir ko paprašyti pardavėjo, jei ne.
Kelionės dienpinigiai suskaičiuojami pagal oficialius dydžius.

Ta pati programėlė tinka ir kitiems: vadovas joje tvirtina, buhalterija moka per banką ir mato mėnesį, administratorius tvarko žmones.

![Trys programėlės ekranai: kiek įmonė dar skolinga, iš čekio nuotraukos užpildyta išlaida ir įspėjimas dėl PVM](docs/screenshots/v3/lt/phones.webp)

## Vadovas nusprendžia vienu žvilgsniu

Čekis yra šalia duomenų, su įspėjimu, jei jis pasikartoja arba viršija projekto biudžetą. Jei kas neaišku, vadovas paklausia, ir dėl to išlaidos atmesti nereikia.

![Tvirtinimas: išlaidų sąrašas, degalų čekio nuotrauka ir mygtukai atmesti, klausti, patvirtinti](docs/screenshots/v3/lt/approvals.webp)

## Vienas pavedimas, ir visi turi savo pinigus

Buhalterė pažymi žmones ir apmoka visus iš karto, per banką arba SEPA failu. Pavedimas įrašomas anksčiau, nei apie jį sužino bankas, todėl nutrūkęs ryšys niekada nereiškia
mokėjimo du kartus.

![Apmokėjimai: pažymėti trys žmonės, pavedime matyti, kas kiek gaus](docs/screenshots/v3/lt/payments.webp)

## Mėnuo jau suskaičiuotas

Pagal žmones, pagal kategorijas, su grįžtančiu ir prarastu PVM. Į apskaitos programą išeina PDF, CSV arba XML failu.

![Mėnesio ataskaita: lapkričio sumos ir lentelė pagal žmones](docs/screenshots/v3/lt/month.webp)

## Tinka įmonei, kuri jau dirba

Žmonės prisijungia paskyra, kurią jau turi („OpenID Connect“). Pardavėjas randamas pagal PVM kodą ES registre (VIES). Įmonės kortele apmokėta išlaida tvirtinama kaip ir visos,
tik pinigų už ją niekam grąžinti nereikia. Viskas lietuviškai ir angliškai, šviesiam ir tamsiam ekranui, nuo mažo telefono iki plataus monitoriaus.
Sistemą įmonė laiko savo kompiuteryje, ir čekiai niekam kitam nesiunčiami.

## Kas pridėta 3 versijoje

2.0 versijoje buvo galima pateikti, patvirtinti ir pažymėti, kad apmokėta. Kitos idėjos atėjo iš kitų programų, iš dėstytojo ir iš to, kas 2.0 versijoje buvo nepatogu.

![Testinis bankas: kas gauna pinigus, kiek, ir mygtukai patvirtinti arba atšaukti](docs/screenshots/v3/lt/bank.webp)

| Kas pridėta | Kodėl ir iš kur idėja |
|---|---|
| **Testinis bankas**, kuris apmoka, atmeta, vėluoja arba neatsako | Dėstytojo pasiūlymas. Tikram bankui reikia licencijos, be to, jis nesugenda tada, kai nori pamatyti, kas tada nutiks |
| **Išlaida užrakinama prieš mokėjimą**, o po jo pažymima apmokėta arba atlaisvinama | Dvi buhalterės neapmokės tos pačios išlaidos, o bankui atmetus ją galima apmokėti iš naujo |
| **SEPA failas** | Įmonei, kurios bankas neprijungtas: failas įkeliamas į jos pačios internetinį banką |
| **„Klausti“ užuot atmetus** | Tai turi „Pleo“ ir „Expensify“. Dažniausiai trūksta tik vienos smulkmenos |
| **Vienas PDF** su čekiu, kas patvirtino ir kas apmokėjo | Lietuviška programa „Vecticum“. Buhalterija saugo vieną failą, o ne tris |
| **Ar grįš PVM**, pasakoma dar prieš pateikiant | Paprastai netinkamą čekį buhalterija pastebi po savaitės, kai parduotuvė jau toli |
| **Darbas be ryšio** ir patys atsinaujinantys sąrašai | Čekiai atsiranda degalinėse ir kelionėse, o vadovui neturi reikėti spausti „Atnaujinti“ |
| **Demonstracija be serverio** | Niekas nediegs duomenų bazės tam, kad pažiūrėtų svetimą projektą |

## Išbandykite dabar

**Naršyklėje.** [Atidarykite demonstraciją](https://eddogy.github.io/expenseflow/) ir pasirinkite, kas esate: darbuotojas, vadovė ar buhalterė.

**„Android“ telefone.** [Atsisiųskite APK](https://github.com/Eddogy/expenseflow/releases/latest) („Android 7“ ar naujesnis), atidarykite ir spauskite „Išbandyti su išgalvota įmone“.
Jei neturite čekio po ranka, spauskite „+“ ir imkite mūsų: telefonas jį perskaitys jūsų akyse. APK yra ne iš „Google Play“, todėl telefonas paklaus, ar juo pasitikite.

<details>
<summary><b>Visa sistema savo kompiuteryje</b> („Docker“, 5–10 min.)</summary>

Reikia tik [„Docker Desktop“](https://www.docker.com/products/docker-desktop/) ir „git“.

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

**Programėlė su šiuo serveriu:** telefone tame pačiame „Wi-Fi“ įrašykite `http://<šio kompiuterio adresas>:8080`, prieš tai `.env` faile nurodę `WEB_BIND`
(žr. [`.env.example`](.env.example)), emuliatoriuje – `http://10.0.2.2:8080`. [Kaip programėlę surinkti pačiam](mobile/README.md).

</details>

<details>
<summary><b>Savo įmonei, tuščia</b></summary>

`start.ps1 -Company` (arba `start.sh --company`) → http://localhost:8090. Trumpas vedlys paklausia įmonės ir jos sąskaitos,
priima iš „Excel“ nukopijuotą žmonių sąrašą ir paruošia jiems kvietimus.

Kaip laikyti serveryje internete, aprašyta [`deploy/README.lt.md`](deploy/README.lt.md).

</details>

## Kaip veikia demonstracija

Už nuorodos nėra jokio serverio, todėl ji veikia dieną ir naktį ir nieko nekainuoja. „GitHub“ tik išdalija failus. Jūsų naršyklė atsisiunčia tą patį C# serverį, kurį leistų įmonė
(surinktą į „WebAssembly“, apie 12 MB), ir paleidžia jį pačiame puslapyje kartu su išgalvota įmone, jos duomenų baze atmintyje ir testiniu banku. „Android“ programėlė tą patį daro telefone.

**Ką išbandyti per dvi minutes**

1. Pasirinkite darbuotoją Paulių. Slaptažodžio niekas neprašo. Spauskite „Nauja išlaida“ ir imkite vieną iš trijų pavyzdinių čekių: forma užsipildo pati.
2. Juostoje viršuje tapkite vadove Egle ir patvirtinkite išlaidą.
3. Tapkite buhaltere Gabija. Puslapyje „Apmokėjimai“ pažymėkite išlaidą ir mokėkite. Atsidaro testinis bankas, ir jūs nusprendžiate, kas įvyks: apmokėta, neteisinga sąskaita, trūksta pinigų, bankas neatsako.
4. Toje pačioje juostoje atidarykite „Demonstracija“: sulėtinkite ryšį arba išjunkite serverį ir matykite kiekvieną puslapio užklausą.

| | Kuo skiriasi nuo tikros įmonės |
|---|---|
| Taisyklės, teisės ir sumos | Niekuo: tai tas pats kodas |
| Serveris | Veikia jūsų naršyklėje arba telefone, o ne įmonės kompiuteryje |
| Ką įvedate | Niekur neiškeliauja ir dingsta atnaujinus puslapį ar uždarius programėlę. Įmonėje tai lieka „SQL Server“ duomenų bazėje |
| Kas tai mato | Tik jūs. Naršyklė ir telefonas turi kiekvienas savo įmonę |
| Pinigai | Tik testinis bankas, nieko tikro |
| Ataskaitos PDF | Nėra, naršyklė jo nupiešti negali; CSV ir XML veikia |
| Pardavėjas pagal PVM kodą, įmonės paskyra | Nėra, jiems reikia interneto ir tikro serverio |

Telefone viskas taip pat: pasirenkate, kuo būsite, o vėliau paspaudžiate žmogų viršuje ir „Pasirinkti kitą žmogų“. Norėdami pamatyti, kaip viena išlaida iš tikro telefono nukeliauja į vadovės
kompiuterį, paleiskite visą sistemą savo kompiuteryje.

## Kieno tai darbas

2.0 versija buvo mano trečio semestro kursinis projektas (Programų sistemos, Kauno kolegija, 2026 m. ruduo). Po įvertinimo tęsiau savo noru,
ir 3.0 – jau mano paties projektas. **Didžiąją dalį kodo parašė DI.** Aš planavau sistemą, sprendžiau, kaip ji turi elgtis, ir išbandžiau
ją kiekvieno naudotojo akimis. Galiu paaiškinti, kodėl ji veikia taip, o ne kitaip.

© 2026 Edgaras Mitkus. Kodą galite skaityti ir paleisti, kad išbandytumėte. Naudoti kitame produkte, leisti įmonės darbui ar rodyti kaip savo
galima tik gavus mano raštišką leidimą: žr. [`LICENSE`](LICENSE) (anglų kalba).

## Kaip sudaryta

[Kaip veikia ExpenseFlow](docs/lt/ARCHITEKTURA.md) paaiškina schemomis: išlaidos gyvenimas, kaip išeina pinigai, duomenų bazė, kas ką mato, kur sistema veikia
ir kodėl padaryta būtent taip. Tas pats spausdinti ar siųsti: [ExpenseFlow.pdf](docs/lt/ExpenseFlow.pdf).

![Iš ko sudaryta „ExpenseFlow“ ir kas į ką kreipiasi](docs/diagrams/layers.lt.svg)

| Dalis | Technologija | Kodėl |
|---|---|---|
| Serveris | C# 14, ASP.NET Core, EF Core, Identity | Tos pačios taisyklės svetainei, telefonui ir demonstracijai |
| Svetainė | React 19, TypeScript, Vite, TanStack Query | API tipai sugeneruojami iš OpenAPI aprašo, todėl serverio pakeitimas sustabdo surinkimą, o ne sugadina ekraną |
| „Android“ | React Native, Expo, ML Kit | Ta pati kalba kaip svetainėje; čekis perskaitomas be serverio |
| Demonstracija | Tas pats C# serveris, surinktas į WebAssembly | Lankytojas gali išbandyti be jokio serverio |
| Duomenų bazė | SQL Server | Paskutinė apsauga: dviem žmonėms tą pačią akimirką paspaudus „Mokėti“, ji įleidžia vieną pavedimą |
| Patikros | xUnit, Testcontainers, Vitest, Jest, Playwright, axe, gitleaks | Kiekvienam pakeitimui |

**Kodėl dalys tokios skirtingos.** Du trečio semestro dalykai prašė sistemos bent iš trijų skirtingų dalių (heterogeninės), todėl C#, TypeScript ir SQL čia susitinka sąmoningai.
Tai ir naudinga, nes kiekviena dalis daro tai, ką moka geriausiai: telefonas turi kamerą ir perskaito čekį, naršyklėje telpa buhalterijos lentelės, o apie pinigus sprendžia
tik serveris. Kaina ta, kad dalys gali viena kitos nesuprasti. Todėl jos turi bendrą sutartį `openapi.json`, ir ji tikrinama su kiekvienu pakeitimu.

**Kas duoda greitį**

- Puslapis atsisiunčia tik savo kodą. Failai keliauja suspausti, o naršyklė juos pasilieka: pirmą kartą apie 500 KB, antrą – 9 KB.
- Kol vadovas skaito vieną išlaidą, kita jau kraunama (TanStack Query).
- Duomenų bazė turi indeksus dažniausiems klausimams: mano išlaidos, laukia tvirtinimo, galimas dublikatas.
- Čekį perskaito pats telefonas, todėl nereikia laukti, kol nuotrauka nukeliaus į serverį ir grįš atsakymas.

Kiek tai skaičiais: [žemiau](#taisyklės-ir-jas-saugantys-testai).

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
| Serveris: taisyklės ir servisai | 572 | `dotnet test --project tests/ExpenseFlow.Tests --filter-not-trait "Category=Integration"` |
| Serveris su tikru „SQL Server“ konteineryje | 100 | tas pats su `--filter-trait "Category=Integration"`, reikia „Docker“ |
| Svetainė | 250 | `cd web && npm ci && npm test` |
| „Android“ | 210 | `cd mobile && npm ci && npm test` |
| Visa sistema naršyklėje, kartu su prieinamumo patikra | 49 | `cd web && npm run e2e`, reikia „Docker“ |
| Demonstracija be serverio | 13 | `cd web && npm run build:demo && npm run e2e:demo` |

Serveris atsako per 5–9 ms. Kai bazėje 10 000 išlaidų, sąrašai atsidaro per pusę sekundės ar greičiau; ilgiausiai, apie 2,5 s, trunka mėnesio
su 6 000 išlaidų PDF. Lėtame telefone su lėtu 4G jau po 1,2 s yra į ką žiūrėti ([visi matavimai](docs/lt/ARCHITEKTURA.md#15-ar-greita), vienas nešiojamasis
kompiuteris, vienas naudotojas).

## Kas sugedo ir kaip pataisyta

- **Pinigus buvo galima sumokėti du kartus.** 2.0 versija išsiųsdavo mokėjimą ir tik tada jį įrašydavo. Nutrūkus ryšiui, išlaida likdavo „neapmokėta“.
  Dabar pavedimas pirmiausia įrašomas ir turi savo numerį, o bankas tą patį numerį apmoka vieną kartą.
- **Čekio skaitymas veikė kuriant, o išleistoje programėlėje – ne.** Galutinis surinkimas išmeta nenaudojamą kodą ir kartu išmetė dalį „ML Kit“.
  Nuo tada emuliatoriuje bandoma pati galutinė versija.
- **Pigų pirkinį programėlė perskaitydavo kaip 21,00 €, o visi testai buvo žali.** Didžiausias skaičius čekyje buvo PVM tarifas, 21,00 %, ir programėlė jį palaikė suma.
  Tai parodė bandymas su 240 nuotraukų: klydo 12 iš 40 ryškių čekių. Dabar procentai suma nelaikomi, suma palyginama su PVM, o jei nuotrauka neryški, laukas lieka tuščias.

Daugiau DI klaidų kuriant 3 versiją ir kaip jos rastos: [`docs/DI_KLAIDOS.md`](docs/DI_KLAIDOS.md).

## Ko nėra

- Neprijungtas tikras bankas: tam reikia licencijos arba mokamo tarpininko. SEPA failas sudarytas pagal dviejų bankų viešus aprašus, bet jokiam bankui dar neduotas.
- Prisijungimas įmonės paskyra išbandytas tik su testine tarnyba, ne su tikra „Microsoft“ ar „Google“ įmone.
- „iPhone“ versijos nėra, o „Android“ programėlė bandyta emuliatoriuose („Android“ 7 ir 17), ne daugelyje tikrų telefonų. Serveris pačiame telefone veikia su „Android 17“. Su „Android 7“ ir 2016 m. naršyklės varikliu jis nepasileidžia: programėlė tai pasako ir pasiūlo naršyklę.
- Apskaitos programos priima CSV arba XML failą; tiesioginio ryšio nėra su jokia.

**Jei ji būtų siūloma įmonėms**, kiti žingsniai būtų ryšys su banku, čekiai el. paštu ir tiesioginis ryšys su apskaitos programa.
Kiekvienam reikia sutarties arba nuolat veikiančio serverio, todėl tai idėjos, o ne pažadai.

## Aplankai

Serveris ir testinės tarnybos yra `src/`, svetainė – `web/`, „Android“ programėlė – `mobile/`. Serverio testai – `tests/`, schema ir pavyzdiniai duomenys –
`db/`, o kaip paleisti serveryje, aprašyta `deploy/`.

Visi žmonės, įmonės ir čekiai čia išgalvoti.
