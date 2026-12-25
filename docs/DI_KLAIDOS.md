# DI klaidos, rastos kuriant 3.0

[English](AI_MISTAKES.md)

Kam šis sąrašas: kodą daugiausia rašo DI, todėl svarbu parodyti, kad jo darbas tikrinamas. Kiekviena eilutė – ką DI padarė blogai, kaip tai paaiškėjo ir kas pasikeitė.

| Data | Klaida | Kaip rasta | Kaip ištaisyta |
|---|---|---|---|
| 2026-12-23 | Demonstraciniuose duomenyse buvo tikrų įmonių pavadinimai su išgalvotais kodais ir projektais | Vieną pastebėjau pats; pavadinimai patikrinti Registrų centro sąraše | Visos įmonės išgalvotos, pavadinimai patikrinti, kodų kontrolinis skaitmuo tyčia neteisingas |
| 2026-12-23 | Pavyzdiniai čekiai atrodė nupiešti ir turėjo prierašus „NETIKRAS“, „Tai ne finansinis dokumentas“ | Mano peržiūra | Čekiai piešiami kaip telefono nuotrauka pagal tikro kvito išdėstymą, vienas antspaudas |
| 2026-12-23 | Duomenų bazėje buvo 70 čekių įrašų, bet nė vieno failo: paspaudus – „Čekio failas nerastas“ | Peržiūrint pradinių duomenų kodą | Failai sukuriami fone paleidus programą, yra testas |
| 2026-12-23 | PDF antspaudo rėmelis išsitempė per pusę lapo, antspaudas čekyje uždengė raidę | Peržiūrėta akimis, testai to nerodė | Rėmelis apkarpytas pagal tekstą, antspaudas perkeltas |
| 2026-12-23 | Datos buvo perstumiamos bet kokiu dienų skaičiumi, todėl biuro prekės „pirktos“ sekmadienį | Peržiūrint duomenis | Perstumiama tik ištisomis savaitėmis |
| 2026-12-23 | 2.0 siuntė pinigus bankui ir tik tada įrašė apmokėjimą: nutrūkus ryšiui išlaida liko „neapmokėta“, ją buvo galima sumokėti antrą kartą | Peržiūrint mokėjimo kodą prieš 3.0 | Pavedimas įrašomas prieš siunčiant, turi savo numerį; tas pats numeris antrą kartą nesumoka |
| 2026-12-23 | Dviem buhalteriams paspaudus „Apmokėti“ kartu, viena sutapusi išlaida atmesdavo visą paketą | Naujas testas su 6 vienalaikėmis užklausomis | Atmetama tik ta eilutė, kitos apmokamos |
| 2026-12-23 | Naujam vadovui teisių suteikti buvo neįmanoma: paskyroms reikėjo pavaldinių, o darbuotojo formai – vadovo teisės | Bandant sukurti vadovą naršyklėje | Teisė duodama puslapyje „Paskyros ir vaidmenys“, pavaldiniai – po to |
| 2026-12-23 | Žmogus, kuris yra ir vadovas, ir buhalteris, nematė tvirtinimo meniu | Peržiūrint, kaip meniu renkasi vaidmenį | Meniu ir puslapių sargas žiūri į visas teises, yra naršyklės testas |
| 2026-12-23 | Įkeltoje čekio nuotraukoje likdavo telefono įrašyta vieta (GPS), laikas ir įrenginys | Saugumo peržiūra | Paslėpti duomenys pašalinami įkeliant, pats vaizdas nekeičiamas; testas su tyčia sugadintais failais |
| 2026-12-24 | Paruoštoje svetainėje telefono sąrašų ženkliukai buvo pasislinkę, nors kuriant atrodė gerai: surinkimo įrankis perrašė stilius senoms naršyklėms ir pakeitė, kuri taisyklė laimi | Paprašiau patikrinti senas naršykles, todėl atidaryta paruošta svetainė, o ne kūrimo versija | Stiliams nurodytas savas naršyklių sąrašas (`cssTarget`); patikrinta paruošta versija |
| 2026-12-24 | „Safari“ 15 nerodė prisijungimo kortelės ir sąrašų, o 2022 m. „Firefox“ lūždavo tvirtinimo puslapis | Atidaryta 2022 m. „Chrome“, „Firefox“ ir „Safari“ varikliuose | Pakeista viena puslapio taisyklė, sename „Safari“ išjungtos popieriaus įkirpos, o naujesni JavaScript metodai uždrausti TypeScript nustatymuose |
| 2026-12-24 | Taisant žemą langą, paslėptas meniu nustūmė visą puslapį žemyn | Peržiūrėjus nuotraukas; automatinė patikra to nerodė | Taisyklė galioja tik ten, kur meniu yra juosta viršuje |
| 2026-12-24 | Demonstracija be serverio nebesirinko: serveryje atsirado nauja dalis, o čekius piešiantis įrankis apie ją nežinojo | Prieš baigiant iš naujo surinkta demonstracija, o ne vien paleisti serverio testai | Įrankis registruoja tas pačias dalis kaip serveris; „GitHub“ demonstraciją surenka kiekvienam pakeitimui |
| 2026-12-24 | Vadovą, kuris dėl išlaidos tik klausė, bet nieko netvirtino, buvo galima ištrinti, ir jo klausimas dingtų iš istorijos | Peržiūrint iš 2.0 likusį kodą | Klausęs vadovas nebetrinamas, tik išjungiamas; yra testas |
| 2026-12-24 | Esant blogam ryšiui programėlė jungdamasi laukdavo be galo: laiko riba galiojo ne visiems prašymams | Peržiūrint programėlės kodą | Viena laiko riba visiems prašymams, yra testas |
| 2026-12-24 | Angliškoje svetainėje kalendoriaus savaitės dienos liko lietuviškos | Paspaudus kiekvieną puslapio dalį abiem kalbomis | Dienų pavadinimai imami pagal kalbą |
| 2026-12-24 | Pigaus pirkinio sumą programėlė pasiūlydavo 21,00: didžiausias skaičius kvite buvo PVM tarifas. Klydo 12 iš 40 ryškių čekių | Bandymas su 240 čekių nuotraukų telefone; testai to nerodė, nes juose vienintelis kvitas su tarifu „21,00%“ kainavo daugiau nei 21 € | Procentai nebelaikomi suma, suma patikrinama su PVM; neryškioje nuotraukoje suma paliekama tuščia |
| 2026-12-25 | Nešiojamajame su padidintomis „Windows“ raidėmis prisijungimo puslapis netilpo, o „Patvirtinti“ mygtukas buvo nukirstas: platus langas visada tikrintas aukštas | Parodžiau savo „Firefox“ langą | Tikrinama ir 1311×668; prisijungimas ir sprendimo mygtukai telpa į pirmą ekraną |
| 2026-12-25 | Pranešimas „Išlaida patvirtinta“ uždengdavo mygtuką „Patvirtinti visas“ | Perėjus visą kelią žemame lange ir peržiūrėjus nuotraukas | Pranešimas rodomas virš juostos |
| 2026-12-25 | Banko lange kalbos mygtukai „LT“ ir „EN“ ekrano skaitytuvui turėjo kitą vardą, nei matyti | Naršyklės testas su prieinamumo patikra | Vardas prasideda tuo, kas matoma |
| 2026-12-25 | Galutinėje programėlėje liko bandomasis adresas `localhost`: surinkimo įrankis nepastebėjo, kad adresas pasikeitė, ir paėmė seną kodą. Išgalvota įmonė telefone nepasileido | Paruošta programėlė įdiegta švariame emuliatoriuje prieš skelbiant; visi testai praėjo | Kodas kaskart surenkamas iš naujo, o skriptas pabaigoje patikrina, koks adresas įrašytas |
| 2026-12-25 | Filmo nuoroda atidarydavo programą, o ne filmą, visiems, kas svetainėje jau buvo: demonstracija pati atsakydavo į kiekvieną adresą | Paspaudžiau nuorodą paskelbtoje svetainėje; tikrinta buvo tik švariomis naršyklėmis | Failas atidaromas kaip failas, taip pat naršyklėje su sena kopija; yra testas |
| 2026-12-25 | Pasirinkus kitą žmogų rodė „nerasta“: programa grįždavo į adresą, kurio tas žmogus neturi | Paskelbtoje svetainėje pasirinkau buhalterę | Programa pirma pasitikrina, ar tas žmogus gali matyti puslapį; yra testas visoms rolėms |
