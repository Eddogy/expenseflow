// Bendras rėmas visiems puslapiams: meniu, turinys, poraštė.
// Iki 1180 px meniu tampa ištraukiamu iš kairės – HTML tas pats, skiriasi tik CSS.
import { useQuery } from '@tanstack/react-query';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { menuCounts } from '../features/attention/attention.ts';
import { dashboardQuery } from '../api/queries.ts';
import { useCanSubmit, useRoles } from '../auth/useAuth.ts';
import type { Role } from '../api/types.ts';
import { AttentionBell } from './AttentionBell.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { BusyIndicator } from './BusyIndicator.tsx';
import { Loading } from './Feedback.tsx';
import { Logo } from './Logo.tsx';
import { ToastHost } from './Toast.tsx';
import { UserMenu } from './UserMenu.tsx';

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
// Finansų duomenis keičia tik buhalteris, administratorius tik peržiūri; „Mano išlaidos“ – visiems.

// Meniu punktai su vaidmenimis: kiekvienas mato tik savo. Tai tik patogumas – prieigą tikrina API.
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

// Metai poraštei – skaičiuojami vieną kartą
const year = new Date().getFullYear();

// Turi sutapti su @media (max-width: 1180px) site.css
const MOBILE_MENU_QUERY = '(max-width: 1180px)';

export function Layout() {
  const roles = useRoles();
  // Administratorius išlaidų neteikia
  const canSubmit = useCanSubmit();
  const counts = menuCounts(useQuery(dashboardQuery()).data?.counts);
  // Vadovui „Apmokėjimai“ – tik kai yra ką apmokėti (direktorius apmoka buhalterės išlaidą, R11)
  const visibleMenu = menu
    .map((group) => ({ ...group, items: group.items.filter((item) => item.roles.some((r) => roles.includes(r)) && !(item.to === '/payments' && !roles.includes('Buhalteris') && (counts['/payments'] ?? 0) === 0)) }))
    .filter((group) => group.items.length > 0); // grupės be punktų nerodomos

  const [navOpen, setNavOpen] = useState(false);
  // Animacija tik trumpam po paspaudimo – kitaip keičiant lango dydį meniu „iššoktų“
  const [animate, setAnimate] = useState(false);

  // Fokusui perkelti ant mygtuko
  const openButton = useRef<HTMLButtonElement>(null); // ☰ mygtukas viršutinėje juostoje
  const closeButton = useRef<HTMLButtonElement>(null); // ✕ mygtukas meniu viduje
  // Fokusą į ☰ grąžiname po atnaujinimo – kol meniu atidarytas, ☰ yra inert
  const restoreFocus = useRef(false);

  // Pasikeitus puslapiui fokusas perkeliamas į turinį, kad ekrano skaitytuvas jį perskaitytų
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  // Lyginame su ankstesniu adresu – StrictMode efektus paleidžia du kartus
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      mainRef.current?.focus(); // veikia, nes <main> turi tabIndex={-1} (žemiau)
    }
  }, [pathname]); // tik pasikeitus adresui (grįžimas į nuorodą #turinys pathname nekeičia)

  // Naudotojo atidarymai ir uždarymai – su animacija; uždarymas dėl lango pločio – be jos
  const changeNav = (open: boolean) => {
    setAnimate(true);
    setNavOpen(open);
  };
  const close = () => changeNav(false);

  const closeAndReturnFocus = () => {
    restoreFocus.current = true;
    changeNav(false);
  };

  // Esc uždaro meniu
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

    // Platesniame lange ištraukiamo meniu nebėra – būseną išvalome, kad puslapis neliktų inert
    const query = window.matchMedia(MOBILE_MENU_QUERY);
    const onResize = () => {
      if (!query.matches) setNavOpen(false);
    };
    query.addEventListener('change', onResize);

    return () => {
      window.removeEventListener('keydown', onKey);
      query.removeEventListener('change', onResize);
    };
  }, [navOpen]); // masyvas – nuo ko priklauso efektas: paleisti iš naujo tik pasikeitus navOpen

  // Po 0,3 s animaciją išjungiame (ji trunka 0,22 s)
  useEffect(() => {
    if (!animate) return;
    const timer = window.setTimeout(() => setAnimate(false), 300);
    return () => window.clearTimeout(timer);
  }, [animate]);

  // Meniu užsidarė – grąžiname fokusą į ☰
  useEffect(() => {
    if (!navOpen && restoreFocus.current) {
      restoreFocus.current = false;
      openButton.current?.focus();
    }
  }, [navOpen]);

  return (
    // nav-open – meniu ištrauktas; nav-animate – trumpam po paspaudimo
    <div className={`shell${navOpen ? ' nav-open' : ''}${animate ? ' nav-animate' : ''}`}>
      {/* Nuoroda praleisti meniu (matoma tik naudojant Tab) */}
      {/* inert – kol meniu atidarytas, fokusas negali pabėgti už jo */}
      <a className="skip-link" href="#turinys" inert={navOpen}>
        Pereiti prie turinio
      </a>

      <div className="topbar" inert={navOpen}>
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
        <AttentionBell />
        {/* „+“ – nauja išlaida vienu paspaudimu telefone */}
        {canSubmit && (
          <Link to="/expenses/new" className="icon-btn topbar-add" aria-label="Nauja išlaida" title="Nauja išlaida">
            <Icon name="plus" />
            {/* Siaurame telefone lieka tik „+“ */}
            <span className="topbar-add-text">Nauja išlaida</span>
          </Link>
        )}
      </div>

      {/* Kompiuteryje – viena eilutė viršuje (NF1), telefone – ištraukiamas iš kairės */}
      <header className="app-header" id="main-menu">
        <div className="menu-head">
          <Link to="/" className="brand" onClick={close}>
            <Logo />
          </Link>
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

        <nav className="main-nav" aria-label="Pagrindinis meniu">
          {visibleMenu.map((group) => (
            // Grupės pavadinimas skaitytuvui, nors juostoje jis nematomas
            <div className="nav-group" key={group.title} role="group" aria-labelledby={`nav-title-${group.title}`}>
              <p className="nav-title" id={`nav-title-${group.title}`}>
                {group.title}
              </p>
              <div className="nav-items">
                {group.items.map((item) => (
                  // end: „/“ ir „/expenses“ aktyvūs tik tiksliai sutapus (kitaip svetima išlaida paryškintų „Mano išlaidos“)
                  <NavLink key={item.to} to={item.to} end={item.to === '/' || item.to === '/expenses'} className="nav-link" onClick={close} viewTransition>
                    <span className="nav-mark" aria-hidden="true" />
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                    {/* Skaitytuvui – žodžiais, akims – piliulė */}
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

        {canSubmit && (
          <Link to="/expenses/new" className="btn btn-primary menu-cta" title="Nauja išlaida" onClick={close}>
            <Icon name="plus" /> <span className="cta-text">Nauja išlaida</span>
          </Link>
        )}

        <AttentionBell className="bell-desktop" />

        <UserMenu roles={roles} onNavigate={close} />
      </header>

      {/* Tamsus fonas: paspaudus meniu užsidaro; iš Tab eilės pašalintas (yra ✕ ir Esc) */}
      {navOpen && (
        <button type="button" className="backdrop" aria-hidden="true" tabIndex={-1} onClick={closeAndReturnFocus} />
      )}

      <ScrollRestoration />

      <div className="content" inert={navOpen}>
        {/* Pereiti prie turinio veda čia */}
        <main className="app-main" id="turinys" tabIndex={-1} ref={mainRef}>
          {/* Retai naudojami puslapiai kraunami tik prireikus (React.lazy) */}
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>

        <ToastHost />
        <BusyIndicator />
        <footer className="app-footer">
          {/* Versija – kad pranešant apie klaidą būtų aišku, kuri */}
          <span>
            © {year} ExpenseFlow · v{__APP_VERSION__}
          </span>
          <Link to="/privacy">Privatumo pranešimas</Link>
        </footer>
      </div>
    </div>
  );
}
