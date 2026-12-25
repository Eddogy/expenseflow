# Kaip veikia ExpenseFlow

[English](../ARCHITECTURE.md) · [Atgal į README](../../README.lt.md)

Tam, kas nori suprasti sistemą per dvidešimt minučių: kas vyksta su išlaida, kaip išeina pinigai, kas yra duomenų bazėje, kas ką mato
ir kodėl padaryta būtent taip. `Tokiu šriftu` parašytus vardus rasite kode.

Skyrių tvarka – sutrumpinta [arc42](https://arc42.org/overview), o schemos eina nuo visumos prie dalių, kaip [C4 modelyje](https://c4model.com).
Jos nubraižytos įprastu žymėjimu: duomenų srautų, UML, o duomenų bazė – „varnos kojelėmis“.

Kiekvienas vaidmuo visur turi savo spalvą – ir schemose, ir langų nuotraukų numeriuose: darbuotojas mėlynas, vadovas oranžinis, buhalteris violetinis,
administratorius pilkas. Sistemos dalys: žalia – ką mato žmogus, geltona – taisyklės, mėlyna – duomenys. Punktyru apvesta svetima programa.

## 1. Kas svarbiausia

Kai du geri dalykai trukdo vienas kitam, laimi tas, kuris aukščiau.

| | Ką tai reiškia čia |
|---|---|
| 1. Pinigai teisingi | Niekam nesumokama du kartus, niekas nemoka sau, o po metų matyti, kas ką nusprendė |
| 2. Kas ką perka, lieka įmonėje | Jos pačios kompiuteris, jokių mokamų tarpininkų, o čekio nuotrauką perskaito telefonas |
| 3. Aišku ir tam, kas atsidaro kartą per mėnesį | Ekrane vienas darbas, kasdieniai žodžiai, o klaida pasako, ką daryti toliau |
| 4. Nieko nekainuoja ir mažai priežiūros | Viską paleidžia viena komanda, užtenka vieno kompiuterio |

Ko rinktis nebuvo galima: Lietuvos taisyklės (PVM, dienpinigiai, kiek saugomi dokumentai), euras, nulinis biudžetas ir vienas žmogus su DI pagalbininku.

## 2. Visas vaizdas

![Duomenų srautų schema: kairėje keturi vaidmenys, dešinėje bankas, įmonės paskyros, VIES ir apskaitos programa, ir ką kiekvienas siunčia „ExpenseFlow“ bei gauna atgal](../diagrams/context.lt.svg)

Apskaitos programa neprijungta: buhalteris atsisiunčia CSV, XML ar PDF failą ir atidaro jį ten.

Iš dešinėje esančių sistemų kasdien reikia tik banko ir paskyrų, bet ir jų gali nebūti: be banko buhalteris atsisiunčia failą, be įmonės paskyrų žmonės turi slaptažodžius.
Jei VIES neatsako, pardavėjas įrašomas ranka. Niekas iš šalies negali sutrukdyti darbuotojui pateikti išlaidą.

Ką su sistema daro kiekvienas vaidmuo:

![Aštuoniolika panaudos atvejų: penki darbuotojo, keturi vadovo, penki buhalterio ir keturi administratoriaus](../diagrams/use-cases.lt.svg)

Vadovas, buhalteris ir administratorius taip pat yra darbuotojai, todėl viskas, kas mėlyna, priklauso ir jiems.

## 3. Kaip padalytas kodas

Trys sluoksniai ir viena rodyklė aukštyn: duomenų sluoksnis įgyvendina taisyklių sąsajas, todėl pačios taisyklės nuo nieko nepriklauso.

![Trys sluoksniai: naudotojo sąsaja, verslo logika ir duomenys; Infrastructure įgyvendina Application sąsajas](../diagrams/layers.lt.svg)

`Application` nieko nežino apie „SQL Server“, tinklą ar diską. Joje yra sąsajos, pvz., `IBankGateway`, `IPaymentFile`, `IVatRegistry`, o jas įgyvendina
`Infrastructure`. Todėl tos pačios taisyklės veikia testuose su duomenų baze atmintyje, konteineryje su „SQL Server“ ir lankytojo naršyklėje („WebAssembly“).

Viduje kiekvienam darbui skirtas servisas, o kiekvienam dalykui iš išorės – sąsaja:

![Komponentų schema: svetainė ir programėlė naudoja REST API; Application aplanke aštuoni servisai; penkias sąsajas įgyvendina Infrastructure komponentai](../diagrams/components.lt.svg)

`openapi.json` yra sutartis tarp serverio ir abiejų programų. Iš jo sugeneruojami „TypeScript“ tipai, o jei failas ir serveris nesutampa, patikra sustabdo pakeitimą.

## 4. Išlaidos gyvenimas

![Veiklos schema su darbuotojo, vadovo, buhalterio ir banko takeliais](../diagrams/expense-path.lt.svg)

Tas pats vienos išlaidos būsenomis. Rodyklės spalva sako, kieno tai žingsnis:

![Išlaidos būsenos: pateikta, patvirtinta, apmokėta ir atmesta, ir kas ją perkelia iš vienos į kitą](../diagrams/expense-states.lt.svg)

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

## 5. Kada grįžta PVM

PVM įmonei grįžta tik su tinkamu dokumentu. Kai netinkamą po mėnesio pastebi buhalteris, nieko padaryti nebegalima. Čia forma tai pasako, kol žmogus dar stovi prie kasos:

![Sprendimų schema: ar pardavėjas – Lietuvos PVM mokėtojas, ar dokumentas – PVM sąskaita faktūra arba degalų kvitas iki 150 eurų su įmonės pavadinimu; už klientų vaišinimą grįžta pusė](../diagrams/vat.lt.svg)

| Sumokėta 121,00 €, iš jų PVM 21,00 € | Grįžta | Prarandama |
|---|---|---|
| PVM sąskaita faktūra, įranga | 21,00 € | 0,00 € |
| PVM sąskaita faktūra, pietūs su klientu | 10,50 € | 0,00 € |
| Kasos kvitas, įranga | 0,00 € | 21,00 € |
| Degalų kvitas su įmonės pavadinimu | 21,00 € | 0,00 € |
| Degalų kvitas be jo | 0,00 € | 21,00 € |

Sprendžia viena klasė – [`VatCalculator`](../../src/ExpenseFlow.Application/Common/VatCalculator.cs). Mėnesio ataskaita sudeda, kiek prarasta, pas kurį pardavėją ir kodėl.

## 6. Kaip išeina pinigai

![Sekų schema: pavedimas įrašomas, išsiunčiamas bankui, ten patvirtinamas, ir serveris klausia banko, kuo baigėsi](../diagrams/payment.lt.svg)

Pavedimas įrašomas **anksčiau**, nei apie jį sužino bankas. Jei vėliau kas nors nutrūks, pavedimas liks ir sakys, kad pinigai galbūt jau pakeliui.

| Kas nutinka | Kas tada vyksta |
|---|---|
| Du buhalteriai tą pačią akimirką spaudžia „Mokėti“ | Duomenų bazė priima vieną pavedimą, kitam pasakoma, kad kažkas suspėjo pirmas |
| Bankas neatsako siunčiant pavedimą | Pavedimas atšaukiamas. Nuorodos patvirtinti niekas negavo, todėl pinigai išeiti negali |
| Buhalteris patvirtina ir uždaro naršyklę | `PaymentStatusWatcher` kas 30 sekundžių klausia banko, kol kiekvienas pavedimas turi atsakymą |
| Kas nors grįžimo adresą įrašo ranka | Nieko. Adresu netikima, klausiama banko |
| Bankas atmeta vieną eilutę iš trijų | Dvi išlaidos apmokėtos, trečia vėl patvirtinta ir rodo priežastį |

Bandyta ir gyvai: 20 vienodų prašymų apmokėti tas pačias dvi išlaidas išsiųsta tą pačią akimirką, ir taip penkis kartus. Kiekvieną kartą atsirado lygiai
vienas pavedimas. Banko atsakymo paklausus 20 kartų iš karto, pinigai vis tiek įrašyti vieną kartą.

Įmonė be ryšio su banku tą patį pavedimą atsisiunčia SEPA failu (`pain.001.001.09`), įkelia į savo banką ir pažymi, kad apmokėta.

Testinis bankas yra atskira programa. Kas įvyks, pasirenkama jo puslapyje, o kiekvienas pasirinkimas yra maža klasė aplanke
[`Scenarios`](../../src/ExpenseFlow.TestBank/Scenarios): apmokėta, neteisinga sąskaita, trūksta pinigų, lėtas, tylintis.

## 7. Prisijungimas

Svetainė gauna slapuką, kurio „JavaScript“ neperskaito, o kiekvienas pakeitimas neša dar vieną raktą – apsaugą nuo svetimų svetainių. Programėlė gauna raktą
15 minučių ir kitą jam atnaujinti; antrasis laikomas saugioje telefono saugykloje ir veikia vieną kartą.

Su paskyra, kurią įmonė jau turi („Microsoft“, „Google“), telefonas eina per savo naršyklę:

![Sekų schema: programėlė pasilaiko paslaptį, naršyklė parneša kodą vienai minutei, o serveris raktus duoda tik už kodą kartu su paslaptimi](../diagrams/signing-in.lt.svg)

Nuorodą `expenseflow://` gali pagauti ir kita programėlė, bet be paslapties kodas nieko vertas (PKCE).
Įleidžiami tik žmonės iš įmonės sąrašo, o el. paštu tikima tik tada, kai jį patvirtino paskyrų tarnyba.

## 8. Be ryšio ir be perkrovimo

- **Telefone** nauja išlaida su nuotrauka palaukia faile ir išsiunčiama, kai atsiranda ryšys. Jei serveris ją įrašė, bet atsakymas dingo, antras bandymas
  atpažįstamas iš pardavėjo ir dokumento numerio, todėl dviejų niekada nebūna.
- **Svetainėje** naršyklė laiko vieną atvirą ryšį, o serveris juo pasako tik „kažkas pasikeitė“: be numerių ir vardų. Tada puslapis įprastai, su įprastomis
  teisėmis paprašo sąrašo. Vadovo atidaryta išlaida pati nesikeičia: kitaip jis patvirtintų ne tą sumą, kurią perskaitė.

## 9. Kas yra duomenų bazėje

![Duomenų bazės lentelės, svarbiausi jų stulpeliai ir ryšiai](../diagrams/database.lt.svg)

Schemoje nėra `Company` (viena eilutė), `AuditLog`, `RefreshToken` ir „ASP.NET Core Identity“ lentelių.
Visa schema – [`db/ExpenseFlow_schema.sql`](../../db/ExpenseFlow_schema.sql).

Kai kurias taisykles saugo ir duomenų bazė, nes dvi užklausos tą pačią akimirką kode gali praeiti tą pačią patikrą:

- vienai išlaidai – vienas atviras pervedimas (unikalus indeksas su sąlyga);
- to paties failo antrą kartą pateikti negalima (`Sha256` unikalus);
- dviem pakeitus tą pačią išlaidą, antrasis sužino, kad „ką tik kažkas pakeitė“ (`RowVersion`).

Pervedimas turi savo vardo ir sąskaitos kopiją. Žmogui pakeitus banką, seni mokėjimai ir toliau rodo, kur pinigai iš tikrųjų nuėjo.

## 10. Kas ką mato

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

Telefone kiekviena rolė turi savo kasdienius darbus, o failai ir ilgi sąrašai yra svetainėje:

| | Telefone ir svetainėje | Tik svetainėje |
|---|---|---|
| Darbuotojas | Nauja išlaida, dienpinigiai, atsakymas vadovui, savo išlaidų paieška | Slaptažodžio keitimas, visi savo duomenys viename faile |
| Vadovas | Patvirtinti, atmesti, paklausti, komandos mėnesio sumos | Paieška ir filtrai eilėje, visų metų suma |
| Buhalteris | Apmokėti per banką, grąžinti taisyti, mėnesio sumos | PDF, CSV, XML ir SEPA failai, visos išlaidos, pardavėjai, projektai |
| Administratorius | Žmonės, jų teisės, veiksmų žurnalas | Įmonės duomenys, žmonių sąrašas iš „Excel“ |

Programėlė tik neparodo to, kas ne jums. Neleidžia serveris, ir abiem programoms jis atsako vienodai.

## 11. Langai ir jų formos

Svetainėje yra 23 langai. Kiekvienas turi numerį, vieną darbą ir savo vaidmenį; meniu rodo tik tai, ką žmogus gali atidaryti.

![Langų žemėlapis pagal vaidmenį: kas bendra visiems ir kokie langai priklauso darbuotojui, vadovui, buhalteriui bei administratoriui; telefono ženklas žymi langus, kurie yra ir programėlėje](../diagrams/pages.lt.svg)

Langai, pažymėti telefono ženklu, yra ir programėlėje. Tai tas pats darbas siaurame ekrane: vietoj lentelių – kortelės, o svarbiausias mygtukas – apačioje, po nykščiu.

![Trys programėlės langai: pradžia, čekis, užpildęs formą, ir įspėjimas dėl PVM](../screenshots/v3/lt/phones.webp)

Toliau – penki langai, kuriuose žmonės praleidžia daugiausia laiko. Numeriai paveiksle sutampa su numeriais po juo esančioje lentelėje.

### Nauja išlaida (L6)

Čekis lieka šalia formos, todėl niekas nerašo iš atminties.

![Naujos išlaidos forma su numeriais nuo 1 iki 17](../screenshots/v3/lt/pages/new.webp)

| Nr. | Užrašas | Objektas | Kam skirta |
|---|---|---|---|
| 1 | Pirkinys, Dienpinigiai | Jungiklis | Pirkinys turi dokumentą, kelionė apskaičiuojama |
| 2 | – | Paveikslas | Dokumentas; paspaudus atidaromas visas |
| 3 | Pašalinti | Mygtukas | Pašalina failą, kol išlaida nepateikta |
| 4 | Pridėti dar vieną failą | Failų laukas | JPG, PNG arba PDF iki 5 MB, ne daugiau kaip 5 failai |
| 5 | Pardavėjas | Sąrašas | Parenkamas arba pridedamas pagal PVM kodą |
| 6 | Data | Data | Ne vėlesnė kaip šiandien |
| 7 | Suma su PVM | Skaičius | Galutinė čekio suma |
| 8 | Dokumento tipas | Sąrašas | Kasos kvitas, PVM sąskaita faktūra ir kiti |
| 9 | Dokumento Nr. | Tekstas | Pagal jį randami dublikatai |
| 10 | PVM tarifas | Sąrašas | 21, 12, 5 arba 0 % |
| 11 | PVM suma | Skaičius | Palikus tuščią, apskaičiuojama |
| 12 | 2,22 € PVM negrįš | Pranešimas | Paaiškina kodėl ir duoda įmonės duomenis sąskaitai |
| 13 | Kategorija | Sąrašas | Maitinimas, transportas, įranga ir kitos |
| 14 | Projektas | Sąrašas | Iš kurio biudžeto mokama |
| 15 | Aprašymas | Tekstas | Kam ir kodėl išleista |
| 16 | Mokėta įmonės banko kortele | Varnelė | Tada darbuotojui nieko grąžinti nereikia |
| 17 | Pateikti | Mygtukas | Patikrina laukus ir siunčia vadovui |

### Tvirtinimas (L10)

Eilė, dokumentas ir sprendimas – viename lange, todėl vadovas pereina visą eilę iš jo neišeidamas.

![Tvirtinimo langas su numeriais nuo 1 iki 12](../screenshots/v3/lt/pages/approvals.webp)

| Nr. | Užrašas | Objektas | Kam skirta |
|---|---|---|---|
| 1 | Paieška | Tekstas | Pagal numerį, darbuotoją, pardavėją ar projektą |
| 2 | Darbuotojas | Sąrašas | Vieno žmogaus išlaidos |
| 3 | Rikiuoti | Sąrašas | Pagal datą arba sumą |
| 4 | Tik su įspėjimais | Varnelė | Palieka tik tas, kurias verta patikrinti |
| 5 | 13 išlaidų | Varnelė | Pažymi visas, kurios be įspėjimų |
| 6 | Pardavėjas, suma, įspėjimas | Eilės įrašas | Atidaro išlaidą dešinėje |
| 7 | – | Paveikslas | Dokumentas; paspaudus atidaromas visas |
| 8 | Darbuotojas, Pardavėjas, Data … | Duomenys | Viskas, ką įrašė darbuotojas |
| 9 | Komentaras | Tekstas | Būtinas klausiant arba atmetant |
| 10 | Atmesti | Mygtukas | Grąžina darbuotojui su priežastimi |
| 11 | Klausti | Mygtukas | Klausimas, kuris nieko neatmeta |
| 12 | Patvirtinti | Mygtukas | Perduoda išlaidą buhalterijai |

### Apmokėjimai (L12)

Kas pažymėta kairėje, surašyta pavedime dešinėje, ir lygiai tai keliauja į banką.

![Apmokėjimų langas su numeriais nuo 1 iki 9](../screenshots/v3/lt/pages/payments.webp)

| Nr. | Užrašas | Objektas | Kam skirta |
|---|---|---|---|
| 1 | Paieška | Tekstas | Pagal numerį, darbuotoją, IBAN ar pardavėją |
| 2 | Darbuotojas | Sąrašas | Vieno žmogaus išlaidos |
| 3 | Rikiuoti | Sąrašas | Kas laukia ilgiausiai, tas pirmas |
| 4 | Tik su įspėjimais | Varnelė | Palieka tik tas, kurias verta patikrinti |
| 5 | 22 išlaidos | Varnelė | Pažymi visas rodomas išlaidas |
| 6 | Vardas, IBAN, numeris, suma | Pažymėta išlaida | Įtraukiama į pavedimą |
| 7 | Mokėjimo pavedimas | Lapelis | Kas ir kiek gaus; dvi vieno žmogaus išlaidos – viena eilutė |
| 8 | Mokėti 196,95 € | Mygtukas | Įrašo pavedimą ir atidaro banką |
| 9 | Failas bankui | Mygtukas | Tas pats pavedimas SEPA failu |

### Mėnesio ataskaita (L14)

![Mėnesio ataskaita su numeriais nuo 1 iki 7](../screenshots/v3/lt/pages/monthly.webp)

| Nr. | Užrašas | Objektas | Kam skirta |
|---|---|---|---|
| 1 | 2026, 2025 | Metai | Pereina į ankstesnius metus |
| 2 | Sau … Gru | Mėnesių eilutė | Kiekvieno mėnesio suma; paspaudus jis atidaromas |
| 3 | Gruodis 2026 | Lapelis | Sumos pagal kategoriją, PVM ir iš viso |
| 4 | PDF, CSV, XML | Mygtukai | Spausdinti, „Excel“ programai, apskaitos programai |
| 5 | Pagal žmogų | Lentelė | Kiek išleido kiekvienas žmogus ir skyrius |
| 6 | PVM, kuris negrįžo | Lentelė | Pas kurį pardavėją ir kodėl |
| 7 | Išlaidos | Lentelė | Kiekviena mėnesio išlaida su PVM |

### Žmonės (L18)

![Žmonių sąrašas su numeriais nuo 1 iki 5](../screenshots/v3/lt/pages/people.webp)

| Nr. | Užrašas | Objektas | Kam skirta |
|---|---|---|---|
| 1 | Paieška | Tekstas | Pagal vardą, el. paštą, skyrių ar pareigas |
| 2 | Rodyti | Sąrašas | Visi, tik aktyvūs arba tik neaktyvūs |
| 3 | Naujas darbuotojas | Mygtukas | Atidaro tuščią žmogaus formą |
| 4 | Vardas, pavardė, Pareigos … | Lentelė | Paspaudus vardą, atidaromas žmogus |
| 5 | Teisės | Stulpelis | Darbuotojas, vadovas, buhalteris ar administratorius |

## 12. Kur ji veikia

![Kur veikia kiekviena dalis: naudotojo kompiuteris ir telefonas, o įmonės kompiuterio „Docker“ – „Caddy“, „nginx“, API ir duomenų bazė](../diagrams/deployment.lt.svg)

Taip sistema atrodo įmonėje. Išbandant bankas ir paskyros yra testinės programos tame pačiame „Docker“. Internete prieš „nginx“ stovi „Caddy“ ir rūpinasi sertifikatu.

| | Kuo paleidžiama | Kuo skiriasi |
|---|---|---|
| Išbandyti | `start.ps1`, `start.sh` | Pavyzdiniai duomenys, testinis bankas ir testinės paskyros; pasiekiama tik iš šio kompiuterio |
| Įmonei | `start.ps1 -Company` | Tuščia: vedlys paklausia įmonės ir jos žmonių. Sava duomenų bazė, be testinio banko ir paskyrų |
| Internete | [`deploy/`](../../deploy/README.lt.md) | Priekyje „Caddy“ su sertifikatu, atsarginės kopijos ir nieko, kas skirta testams |
| Demonstracija | Nuoroda arba programėlės mygtukas „Išbandyti su išgalvota įmone“ | Jokio kompiuterio: tas pats serveris veikia lankytojo naršyklėje arba telefone, duomenų bazė – atmintyje. Kiekvienas turi savo įmonę, ir atnaujinus puslapį ji dingsta |

Duomenų bazė ir čekiai laikomi „Docker“ tomuose, ne konteineriuose, todėl nauja versija jų neliečia. Duomenų bazę pakeičia „EF Core“ migracijos, kai pasileidžia
serveris. Naršyklė kalbasi tik su vienu adresu: „nginx“ atiduoda svetainę ir perduoda `/api`, todėl nėra svetimų adresų taisyklių (CORS), kurias būtų galima supainioti.

Demonstracijoje „nginx“ vietą užima pati naršyklė (`service-worker.ts`): `/api` užklausas ji perduoda tame pačiame puslapyje veikiančiam serveriui, o failus, pvz.,
filmą, atiduoda tokius, kokie yra.

## 13. Kodėl taip

| Sprendimas | Kodėl | Kiek tai kainuoja |
|---|---|---|
| Vienas serveris ir viena duomenų bazė, o ne daug mažų servisų | 20–50 žmonių įmonėje nėra kam prižiūrėti dešimties programų | Augama didesniu kompiuteriu, o ne jų skaičiumi |
| Taisyklės pačioje esybėje (`Expense`), ne puslapiuose | Viena vieta skaityti ir tikrinti, aplink neapeisi | Klasė ilga |
| Paskutinį žodį dėl PVM ir dienpinigių taria serveris | Įstatymai keičiasi, o svetainė ir programėlė turi sakyti tą patį | PVM užuomina rodoma dar rašant, todėl tas mažas skaičiavimas yra ir svetainėje, ir programėlėje, su savo testais |
| Čekį perskaito telefonas | Nuotraukos neišeina iš įmonės, ir tai nieko nekainuoja | Bandyta su 240 naujų nuotraukų: nesujudintose suma teisinga 199 kartus iš 200. Neryškioje suma paliekama tuščia, o žmogus viską patikrina |
| Demonstracija – tikras serveris, surinktas į „WebAssembly“ | Su sugalvotais atsakymais būtų dvi taisyklių kopijos, ir jos išsiskirtų | Apie 12 MB atsisiuntimo, PDF ten nėra |
| Programėlė be įmonės nematomai atidaro demonstracijos puslapį ir klausia jame veikiančio serverio | Telefonui nereikia rašyti antro serverio, ir niekam nereikia laikyti įjungto kompiuterio | Pradžioje reikia interneto ir telefono su ne visai sena naršykle |
| Po „?“ – paruošti klausimai ir atsakymai, o ne pokalbis su DI | Nekainuoja, nieko niekur nesiunčia ir negali sugalvoti taisyklės | Atsakymus kažkas turi parašyti |
| Nėra eilių, „GraphQL“ ir podėlio serverio | Matavimai jų neprašo | Atsirastų kartu su keliais serveriais |

## 14. Saugumas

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

## 15. Ar greita

Matuota viename nešiojamajame kompiuteryje, „Docker“ paleista sistema. Svetainės eilutės – penkių bandymų vidurinė reikšmė, serverio – šešiasdešimties.

| Kas | Kiek |
|---|---|
| Serverio atsakymas | 5–9 ms, 95 iš 100 atsakymų – iki 11 ms |
| Sąrašas, kai bazėje 10 000 išlaidų | 0,5 s arba greičiau |
| Lėčiausias dalykas: mėnesio su 6 000 išlaidų PDF | apie 2,5 s |
| Svetainė kompiuteryje: turinys ekrane | 0,2 s, antrą kartą 0,1 s |
| Svetainė lėtame telefone su lėtu 4G: jau yra į ką žiūrėti | 1,2 s |
| Tas pats telefonas: visa pradžia pirmą ir antrą kartą | 3,2 s ir 0,9 s |
| Kiek atsiunčiama pirmą ir antrą kartą | apie 500 KB ir 9 KB |
| Kiek puslapis šokinėja kraudamasis (CLS; gerai – iki 0,1) | 0,00 |

Kas padėjo: puslapio juosta yra pačiame HTML ir matoma anksčiau, nei atsisiunčia „JavaScript“; kiekvienas puslapis atsineša tik savo kodą;
o pradžios puslapio sąrašų prašoma kartu su skaičiais, ne po jų.

## 16. Ribos ir rizikos

- Vienas serveris. Gyvi pranešimai ir vienos minutės kodai laikomi jo atmintyje.
- Tik Lietuvos taisyklės: PVM, dienpinigiai ir kasos kvitų ribos.
- Viena valiuta – euras.
- Nebandyta su tikru banku, tikra „Microsoft“ ar „Google“ įmone ir „iPhone“ telefonu.

## 17. Žodynėlis

| Žodis | Ką čia reiškia |
|---|---|
| Išlaida | Vienas čekis arba viena kelionė, už kurią žmogus nori atgauti pinigus |
| Pavedimas | Vienas nurodymas bankui, kuriuo apmokama viena ar daug išlaidų |
| Pervedimas | Viena pavedimo eilutė: viena išlaida, vienas žmogus, viena sąskaita |
| Dienpinigiai | Nustatyta suma už komandiruotės dieną; kiekvienos šalies dydį skelbia valstybė |
| Grįžtantis PVM | PVM, kurį įmonė gali atskaityti, jei dokumentas tam tinka |
| SEPA failas | Mokėjimų sąrašas formatu, kurį priima Europos bankai (`pain.001`) |
| VIES | Viešas ES PVM kodų registras |
| PKCE | Telefone sugalvota paslaptis: pagautas prisijungimo kodas be jos niekam netinka |
| CSRF | Užklausa, kurią svetima svetainė išsiunčia jūsų naršykle jūsų neatsiklaususi |
