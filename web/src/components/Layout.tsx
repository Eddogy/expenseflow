// ============================================================================
// Layout.tsx – bendras svetainės rėmas, kuris matomas VISUOSE puslapiuose:
// meniu viršuje, turinio vieta viduryje ir poraštė apačioje.
// Keičiasi tik turinys (<Outlet />), o juosta ir poraštė lieka – todėl puslapis nemirksi.
//
// Prisitaikymas prie ekrano:
//   • kompiuteryje (> 1180 px) meniu – juosta viršuje;
//   • planšetėje ir telefone (≤ 1180 px) viršuje lieka siaura juosta su ☰, o ŠIS PATS meniu
//     išsitraukia iš kairės. HTML tas pats – skiriasi tik CSS (@media užklausos, site.css).
// React čia atlieka vieną darbą: prisimena, ar ištraukiamas meniu atidarytas (navOpen).
// ============================================================================
import { useQuery } from '@tanstack/react-query';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { menuCounts } from '../features/attention/attention.ts';
import { dashboardQuery } from '../api/queries.ts';
import { useCanSubmit, useRole } from '../auth/useAuth.ts';
import type { Role } from '../api/types.ts';
import { AttentionBell } from './AttentionBell.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { BusyIndicator } from './BusyIndicator.tsx';
import { Loading } from './Feedback.tsx';
import { Logo } from './Logo.tsx';
import { ToastHost } from './Toast.tsx';
import { UserMenu } from './UserMenu.tsx';

// Tipai (TypeScript): aprašo, kokios formos yra meniu duomenys, kad klaidą pamatytume rašydami, o ne naršyklėje.
interface MenuItem {
  to: string; // adresas
  label: string; // užrašas
  icon: IconName; // ikona (rodoma tik ištraukiamame meniu telefone)
  roles: readonly Role[]; // kuriems vaidmenims šis punktas rodomas
}

interface MenuGroup {
  title: string; // grupės pavadinimas (rodomas tik ištraukiamame meniu telefone; kompiuterio juostoje grupių užrašų nėra)
  items: readonly MenuItem[];
}

const ALL: readonly Role[] = ['Darbuotojas', 'Vadovas', 'Buhalteris', 'Administratorius'];
// Finansų duomenis (visos išlaidos, pardavėjai, projektai) keičia tik buhalteris; administratorius juos tik peržiūri.
// „Mano išlaidos“ – visiems: kiekvienas, ir administratorius, yra darbuotojas ir teikia savo išlaidas.

// Meniu – DUOMENYS, o ne HTML: punktus pridedame čia viena eilute, o žemiau esantis ciklas (map) juos pats paverčia nuorodomis.
// Kiekvienas punktas turi vaidmenis, kuriems jis rodomas, todėl kiekvienas naudotojas mato TIK savo punktus (kaip VU4 / VU5
// eskizuose): darbuotojas 2, vadovas 4, buhalteris 8, administratorius 8 – vienoje eilutėje, be grupių užrašų. „Mano duomenys“
// yra naudotojo meniu (UserMenu), „Privatumo pranešimas“ – poraštėje, ne čia. Tai tik patogumas – tikrąją prieigos patikrą visada
// daro API serveris.
const menu: readonly MenuGroup[] = [
  {
    title: 'Darbas',
    items: [
      { to: '/', label: 'Pradžia', icon: 'dashboard', roles: ALL },
      { to: '/expenses', label: 'Mano išlaidos', icon: 'receipt', roles: ALL },
    ],
  },
  {
    title: 'Vadovui',
    items: [
      { to: '/approvals', label: 'Tvirtinimas', icon: 'approve', roles: ['Vadovas'] },
      { to: '/reports/department', label: 'Skyriaus suvestinė', icon: 'chart', roles: ['Vadovas'] },
    ],
  },
  {
    title: 'Finansai',
    items: [
      { to: '/all-expenses', label: 'Visos išlaidos', icon: 'table', roles: ['Buhalteris', 'Administratorius'] },
      { to: '/payments', label: 'Apmokėjimai', icon: 'wallet', roles: ['Buhalteris', 'Vadovas'] },
      { to: '/reports/monthly', label: 'Mėnesio ataskaita', icon: 'report', roles: ['Buhalteris'] },
      { to: '/vendors', label: 'Pardavėjai', icon: 'store', roles: ['Buhalteris', 'Administratorius'] },
      { to: '/projects', label: 'Projektai', icon: 'folder', roles: ['Buhalteris', 'Administratorius'] },
    ],
  },
  {
    title: 'Administravimas',
    items: [
      { to: '/employees', label: 'Darbuotojai', icon: 'users', roles: ['Administratorius'] },
      { to: '/admin/users', label: 'Paskyros', icon: 'shield', roles: ['Administratorius'] },
      { to: '/admin/audit', label: 'Auditas', icon: 'history', roles: ['Buhalteris', 'Administratorius'] },
    ],
  },
];

// Metai poraštei. Skaičiuojame čia, už komponento ribų, – vieną kartą įkeliant puslapį,
// o ne kiekvieną kartą perpiešiant komponentą.
const year = new Date().getFullYear();

// Riba, kai meniu virsta ištraukiamu: TURI SUTAPTI su @media (max-width: 1180px) faile site.css.
// Reikalinga, kad atidarytas meniu užsidarytų, jei langas išplatinamas (pvz., planšetė pasukama).
const MOBILE_MENU_QUERY = '(max-width: 1180px)';

export function Layout() {
  // useState – komponento „atmintis“. Grąžina du dalykus: dabartinę reikšmę (navOpen) ir funkciją
  // jai pakeisti (setNavOpen). Pakeitus reikšmę, React PERPIEŠIA komponentą – todėl meniu atsidaro.
  // false – pradžioje meniu uždarytas.
  // Prisijungusio naudotojo vaidmuo (auth/useAuth.ts): nuo jo priklauso, kuriuos meniu punktus rodome.
  const role = useRole();
  // „Nauja išlaida“ rodoma tik tiems, kas gali teikti išlaidas (administratorius jų neteikia – serveris atmestų)
  const canSubmit = useCanSubmit();
  // Kiek darbų laukia prie kiekvieno punkto (Tvirtinimas 5, Apmokėjimai 3…) – perskaičiuojama perpiešiant (pvz., pakeitus puslapį)
  const counts = menuCounts(useQuery(dashboardQuery()).data?.counts);
  // Vadovui „Apmokėjimai“ rodomi tik kai yra ką apmokėti: tai direktorius, apmokantis buhalterio išlaidą (R11)
  const visibleMenu = menu
    .map((group) => ({ ...group, items: group.items.filter((item) => item.roles.includes(role) && !(item.to === '/payments' && role === 'Vadovas' && (counts['/payments'] ?? 0) === 0)) }))
    .filter((group) => group.items.length > 0); // grupės be punktų nerodomos

  const [navOpen, setNavOpen] = useState(false);
  // Ar dabar rodyti meniu slinkimo animaciją. Ji įjungiama TIK trumpam po ☰/✕/Esc paspaudimo (žr. žemiau),
  // o ne visą laiką – kitaip keičiant lango dydį meniu pats „išsitrauktų“ ir dingtų (site.css, nav-animate).
  const [animate, setAnimate] = useState(false);

  // useRef – „rankenėlė“ į tikrą HTML elementą (ne būsena: pakeitus perpiešimas nevyksta).
  // Reikalinga, kad kodas galėtų PERKELTI FOKUSĄ ant mygtuko: klaviatūros naudotojas turi žinoti, kur yra.
  const openButton = useRef<HTMLButtonElement>(null); // ☰ mygtukas viršutinėje juostoje
  const closeButton = useRef<HTMLButtonElement>(null); // ✕ mygtukas meniu viduje
  // Ženklas „uždarius grąžink fokusą į ☰“. Fokusą grąžiname ne iškart, o PO to, kai React atnaujina puslapį:
  // kol meniu atidarytas, ☰ yra inert, ir fokusas jam duotas per anksti tiesiog neįsijungtų.
  const restoreFocus = useRef(false);

  // --- Puslapio pasikeitimas (SPA prieinamumas) ---
  // Vieno puslapio programoje naršyklė NEPRANEŠA ekrano skaitytuvui, kad atsidarė naujas puslapis (nėra
  // tikro perkrovimo). Todėl pasikeitus adresui patys perkeliame fokusą į turinį (<main>); skaitytuvas
  // perskaito naują puslapį, o klaviatūros naudotojas toliau skaito nuo turinio pradžios, o ne nuo meniu.
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  // Kuriame adrese jau buvome. Lyginame su ankstesniu, o ne „pirmą kartą“, nes kūrimo režime (StrictMode)
  // efektai paleidžiami du kartus ir pirmo paleidimo žymė neveiktų – atsidarius svetainę fokusas šoktų į turinį.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      mainRef.current?.focus(); // veikia, nes <main> turi tabIndex={-1} (žemiau)
    }
  }, [pathname]); // tik pasikeitus adresui (grįžimas į nuorodą #turinys pathname nekeičia)

  // Visi NAUDOTOJO atidarymai ir uždarymai eina per šią funkciją: įjungia animaciją ir pakeičia būseną.
  // (Uždarymas dėl lango išplatinimo naudoja setNavOpen tiesiogiai – jis turi būti be animacijos.)
  const changeNav = (open: boolean) => {
    setAnimate(true);
    setNavOpen(open);
  };
  const close = () => changeNav(false);

  // Uždarius ✕ ar paspaudus foną fokusas grįžta į ☰ – klaviatūros naudotojas nepasimeta.
  const closeAndReturnFocus = () => {
    restoreFocus.current = true;
    changeNav(false);
  };

  // useEffect – „po piešimo padaryk X“. Čia: kol meniu ATIDARYTAS, klausomės klavišo Esc.
  // Kodėl Esc: tai įprastas būdas uždaryti iššokantį langą; be jo klaviatūros naudotojas turėtų ieškoti ✕.
  useEffect(() => {
    if (!navOpen) return; // meniu uždarytas – nieko nedarome

    closeButton.current?.focus(); // atidarius fokusas pereina į meniu

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        restoreFocus.current = true;
        setAnimate(true);
        setNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);

    // Jei langas tampa platesnis už ribą, ištraukiamo meniu nebelieka (CSS vėl rodo juostą), todėl
    // „atidaryto“ meniu būsenos laikyti nebereikia – kitaip likusi puslapio dalis liktų užblokuota (inert).
    const query = window.matchMedia(MOBILE_MENU_QUERY);
    const onResize = () => {
      if (!query.matches) setNavOpen(false);
    };
    query.addEventListener('change', onResize);

    // Šią funkciją React iškviečia, kai meniu užsidaro ar komponentas dingsta: „atsiregistruojame“,
    // kad nekauptume klausytojų (kitaip kiekvienas atidarymas pridėtų dar vieną).
    return () => {
      window.removeEventListener('keydown', onKey);
      query.removeEventListener('change', onResize);
    };
  }, [navOpen]); // masyvas – nuo ko priklauso efektas: paleisti iš naujo tik pasikeitus navOpen

  // --- Meniu animacija tik trumpam ---
  // Praėjus 0,3 s po paspaudimo (animacija trunka 0,22 s) animaciją vėl išjungiame. Todėl vėliau, keičiant
  // lango dydį ir perėjus 1180 px ribą, meniu juda be animacijos ir neiššoka. Laikmatį (setTimeout)
  // būtina išvalyti išeinant, kad nelaikytume būsenos pakeitimo jau dingusiam komponentui.
  useEffect(() => {
    if (!animate) return;
    const timer = window.setTimeout(() => setAnimate(false), 300);
    return () => window.clearTimeout(timer);
  }, [animate]);

  // Antras efektas: kai meniu užsidarė (navOpen tapo false) ir uždarymo funkcija paliko ženklą,
  // grąžiname fokusą į ☰. Efektai vyksta PO piešimo, kai inert jau nuimtas, todėl fokusas pagaunamas.
  useEffect(() => {
    if (!navOpen && restoreFocus.current) {
      restoreFocus.current = false;
      openButton.current?.focus();
    }
  }, [navOpen]);

  return (
    // Klasė „nav-open“ – meniu atidarytas (CSS jį ištraukia); „nav-animate“ – trumpam po paspaudimo, kad meniu slinktų
    <div className={`shell${navOpen ? ' nav-open' : ''}${animate ? ' nav-animate' : ''}`}>
      {/* Prieinamumas: klaviatūra (Tab) pirmiausia nukelia čia, ir galima praleisti visą meniu. Paprastai nematoma. */}
      {/* inert – kol ištraukiamas meniu atidarytas, viskas už jo (ši nuoroda, siaura juosta, turinys) tampa
          „negyva“: neprieinama nei Tab, nei pele, nei ekrano skaityklei. Taip klaviatūros fokusas negali
          „pabėgti“ į užtemdytą puslapį už meniu (tai privaloma modaliniams langams). */}
      <a className="skip-link" href="#turinys" inert={navOpen}>
        Pereiti prie turinio
      </a>

      {/* Siaura juosta su ☰: matoma TIK planšetėje ir telefone (kompiuteryje CSS ją paslepia) */}
      <div className="topbar" inert={navOpen}>
        {/* aria-label – ekrano skaityklei (mygtukas be teksto); aria-expanded – ar meniu dabar atidarytas;
            aria-controls – kurį elementą mygtukas valdo (id="main-menu" žemiau) */}
        <button
          ref={openButton}
          type="button"
          className="icon-btn"
          aria-label="Atidaryti meniu"
          aria-expanded={navOpen}
          aria-controls="main-menu"
          onClick={() => changeNav(true)}
        >
          <Icon name="menu" />
        </button>
        <Link to="/" className="brand">
          <Logo />
        </Link>
        {/* Varpelis – darbai, laukiantys šio žmogaus (telefone – siauroje juostoje, kompiuteryje – šalia naudotojo meniu) */}
        <AttentionBell />
        {/* „+“ – nauja išlaida telefone vienu paspaudimu (meniu viduje esantis mygtukas reikalautų dviejų).
            Tai nuoroda (Link), bet atrodo kaip mygtukas; aria-label – nes turi tik ikoną. Rodoma visiems: kiekvienas yra
            darbuotojas ir gali turėti išlaidų (ir vadovas, buhalteris, administratorius). */}
        {canSubmit && (
          <Link to="/expenses/new" className="icon-btn topbar-add" aria-label="Nauja išlaida" title="Nauja išlaida">
            <Icon name="plus" />
            {/* Žodžiai rodomi, kai juostoje yra vietos (nuo ~520 px); siaurame telefone lieka tik „+“ (žr. site.css) */}
            <span className="topbar-add-text">Nauja išlaida</span>
          </Link>
        )}
        {/* Temos jungiklio siauroje juostoje nėra: jis – ištraukiamo meniu apačioje (kaip kompiuteryje – naudotojo
            meniu), todėl juosta lieka tik darbui ir abiejuose dydžiuose tema keičiama toje pačioje vietoje */}
      </div>

      {/* Meniu: kompiuteryje – VIENA eilutė viršuje (NF1: meniu visada matomas), telefone – ištraukiamas iš kairės */}
      <header className="app-header" id="main-menu">
        <div className="menu-head">
          {/* Link, o ne <a>: keičia adresą nekraudamas puslapio iš naujo */}
          <Link to="/" className="brand" onClick={close}>
            <Logo />
          </Link>
          {/* ✕ matomas tik ištraukiamame meniu (CSS) */}
          <button
            ref={closeButton}
            type="button"
            className="icon-btn menu-close"
            aria-label="Uždaryti meniu"
            onClick={closeAndReturnFocus}
          >
            <Icon name="close" />
          </button>
        </div>

        {/* aria-label – ekrano skaityklei: kas tai per navigacija */}
        <nav className="main-nav" aria-label="Pagrindinis meniu">
          {/* map – iš kiekvieno meniu duomenų elemento padaro HTML elementą. key reikalingas Reactui atpažinti elementus. */}
          {visibleMenu.map((group) => (
            // role="group" + aria-labelledby – ekrano skaitytuvas pasako grupės pavadinimą („Finansai, grupė“), nors kompiuterio
            // juostoje užrašo nematome (jis rodomas tik ištraukiamame meniu telefone).
            <div className="nav-group" key={group.title} role="group" aria-labelledby={`nav-title-${group.title}`}>
              <p className="nav-title" id={`nav-title-${group.title}`}>
                {group.title}
              </p>
              {/* nav-items – grupės punktai: kompiuteryje eilute, telefone stulpeliu */}
              <div className="nav-items">
                {group.items.map((item) => (
                  // NavLink pats prideda klasę „active“, kai adresas sutampa su `to` (linija po punktu – CSS).
                  // end – „Pradžiai“: „/“ yra kiekvieno adreso pradžia, todėl be end ji būtų aktyvi visur. Ir „Mano išlaidoms“:
                  // /expenses/17 gali būti ir KITO darbuotojo išlaida (buhalteris atidaro iš „Visų išlaidų“) – tada
                  // paryškinta „Mano išlaidos“ meluotų.
                  // onClick={close} – paspaudus punktą ištraukiamas meniu užsidaro (kompiuteryje nieko nekeičia).
                  // viewTransition – pereinant naršyklė padaro sklandų perėjimą: juostelė (.nav-mark) nuslysta prie kito punkto
                  <NavLink key={item.to} to={item.to} end={item.to === '/' || item.to === '/expenses'} className="nav-link" onClick={close} viewTransition>
                    {/* Aktyvaus punkto švytinti juostelė – atskiras elementas (ne ::before), kad galėtų nuslysti tarp punktų */}
                    <span className="nav-mark" aria-hidden="true" />
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                    {/* Skaičius – tik jei kažkas laukia. Skaitytuvui – žodžiais („laukia 5“), akims – piliulė */}
                    {(counts[item.to] ?? 0) > 0 && (
                      <span className="nav-count">
                        <span className="visually-hidden">, laukia </span>
                        {counts[item.to]}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* title – užuomina užvedus pelę, kai vidutinio pločio ekrane matomas tik „+“ (žodžiai paslepiami, kad tilptų meniu) */}
        {canSubmit && (
          <Link to="/expenses/new" className="btn btn-primary menu-cta" title="Nauja išlaida" onClick={close}>
            <Icon name="plus" /> <span className="cta-text">Nauja išlaida</span>
          </Link>
        )}

        {/* Varpelis kompiuterio juostoje (ištraukiamame meniu jo nėra – telefone jis siauroje juostoje viršuje) */}
        <AttentionBell className="bell-desktop" />

        {/* Naudotojo meniu: kompiuteryje – ratukas su inicialais dešinėje, telefone – ištraukiamo meniu apačia */}
        <UserMenu role={role} onNavigate={close} />
      </header>

      {/* Tamsus fonas už meniu: matomas tik kai meniu atidarytas (CSS); paspaudus jį meniu užsidaro */}
      {/* tabIndex={-1} ir aria-hidden – fonas paspaudžiamas pele, bet iš Tab eilės ir skaityklės pašalintas
          (klaviatūrai yra ✕ ir Esc, todėl dubliuoti nereikia) */}
      {navOpen && (
        <button type="button" className="backdrop" aria-hidden="true" tabIndex={-1} onClick={closeAndReturnFocus} />
      )}

      {/* ScrollRestoration – po adreso pakeitimo puslapis atsiveria nuo viršaus (o „Atgal“ grąžina ankstesnę
          slinkties vietą). Pats nieko nerodo. Be jo ilgo puslapio slinktis liktų ten, kur buvo. */}
      <ScrollRestoration />

      <div className="content" inert={navOpen}>
        {/* id="turinys" – į jį veda nuoroda „Pereiti prie turinio“; tabIndex={-1} leidžia perkelti fokusą ne tab'u */}
        <main className="app-main" id="turinys" tabIndex={-1} ref={mainRef}>
          {/* Outlet – „skylė“: React Router čia įstato puslapį pagal dabartinį adresą (žr. App.tsx).
              Suspense – kol retai naudojamo puslapio failas dar kraunasi (React.lazy, App.tsx), rodomas „Kraunama…“ */}
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>

        {/* Pranešimai po veiksmų („Išlaida #66 patvirtinta.“) – apačioje, virš turinio */}
        <ToastHost />
        {/* Kraunantis – besisukanti rodyklė ir juostelė viršuje (paspaudimas priimtas, laukiame serverio) */}
        <BusyIndicator />
        <footer className="app-footer">
          {/* Versija poraštėje – kad pranešant apie klaidą būtų aišku, kokią programos versiją naudoja žmogus.
              Atskiros „Pagalbos“ nuorodos nėra: ji vedė į tą patį privatumo pranešimą (skyrių „Kontaktai“). */}
          <span>
            © {year} ExpenseFlow · v{__APP_VERSION__}
          </span>
          <Link to="/privacy">Privatumo pranešimas</Link>
        </footer>
      </div>
    </div>
  );
}
