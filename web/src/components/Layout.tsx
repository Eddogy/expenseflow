// The frame shared by all pages: menu, content, footer.
// Up to 1180 px the menu slides out from the left: the HTML is the same, only the CSS differs.
import { useQuery } from '@tanstack/react-query';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { TextKey } from '../i18n/index.ts';
import { menuCounts } from '../features/attention/attention.ts';
import { dashboardQuery } from '../api/queries.ts';
import { useCanSubmit, useRoles } from '../auth/useAuth.ts';
import type { Role } from '../api/types.ts';
import { DemoBar } from '../demo/index.ts';
import { HelpCircle } from '../features/help/HelpCircle.tsx';
import { useDropdown } from '../lib/useDropdown.ts';
import { useLiveChanges } from '../lib/useLiveChanges.ts';
import { AttentionBell } from './AttentionBell.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { BusyIndicator } from './BusyIndicator.tsx';
import { Loading } from './Feedback.tsx';
import { Logo } from './Logo.tsx';
import { ToastHost } from './Toast.tsx';
import { UserMenu } from './UserMenu.tsx';

interface MenuItem {
  to: string; // address
  twin?: string; // the second page of the same item, changed by tabs
  label: TextKey; // label
  icon: IconName; // icon (shown only in the slide-out menu on a phone)
  roles: readonly Role[]; // which roles see this item
}

interface MenuGroup {
  id: string; // for aria-labelledby
  title: TextKey; // name of the group (shown only in the slide-out menu on a phone; the bar on a computer has no group names)
  items: readonly MenuItem[];
}

const ALL: readonly Role[] = ['Employee', 'Manager', 'Accountant', 'Administrator'];

// Menu items with their roles: people see only their own. This is only a convenience, the API checks the access.
const menu: readonly MenuGroup[] = [
  {
    id: 'work',
    title: 'Work',
    items: [
      { to: '/', label: 'Home', icon: 'dashboard', roles: ALL },
      { to: '/expenses', label: 'My expenses', icon: 'receipt', roles: ALL },
    ],
  },
  {
    id: 'managers',
    title: 'For managers',
    items: [
      { to: '/approvals', label: 'Approvals', icon: 'approve', roles: ['Manager'] },
      { to: '/reports/department', label: 'Team report', icon: 'document', roles: ['Manager'] },
    ],
  },
  {
    id: 'finance',
    title: 'Finance',
    items: [
      { to: '/all-expenses', label: 'All expenses', icon: 'table', roles: ['Accountant'] },
      { to: '/payments', label: 'Payments', icon: 'wallet', roles: ['Accountant', 'Manager'] },
      { to: '/reports/monthly', label: 'Monthly report', icon: 'calendar', roles: ['Accountant'] },
      { to: '/vendors', twin: '/projects', label: 'Lists', icon: 'folder', roles: ['Accountant'] },
    ],
  },
  {
    id: 'administration',
    title: 'Administration',
    items: [
      { to: '/employees', label: 'People', icon: 'users', roles: ['Administrator'] },
      { to: '/company', label: 'Company', icon: 'company', roles: ['Administrator'] },
      { to: '/admin/audit', label: 'Audit', icon: 'history', roles: ['Administrator'] },
    ],
  },
];

// The year in the footer, calculated once
const year = new Date().getFullYear();

// Must match @media (max-width: 1180px) in layout.css
const MOBILE_MENU_QUERY = '(max-width: 1180px)';

export function Layout() {
  const { t } = useTranslation();
  const roles = useRoles();
  // An account without a role is not activated yet, so it cannot submit anything
  const canSubmit = useCanSubmit();
  const counts = menuCounts(useQuery(dashboardQuery()).data?.counts);
  // A manager sees "Payments" only when there is something to pay (the director pays the accountant's expense)
  const visibleMenu = menu
    .map((group) => ({ ...group, items: group.items.filter((item) => item.roles.some((r) => roles.includes(r)) && !(item.to === '/payments' && !roles.includes('Accountant') && (counts['/payments'] ?? 0) === 0)) }))
    .filter((group) => group.items.length > 0); // groups without items are not shown

  useLiveChanges();
  const helpInBar = useDropdown();
  const helpInCorner = useDropdown();
  const [navOpen, setNavOpen] = useState(false);
  // Animated only shortly after a click; otherwise the menu would jump while the window is resized
  const [animate, setAnimate] = useState(false);

  // For moving focus to a button
  const openButton = useRef<HTMLButtonElement>(null); // the ☰ button in the top bar
  const closeButton = useRef<HTMLButtonElement>(null); // the ✕ button inside the menu
  // Focus returns to ☰ after the update: while the menu is open, ☰ is inert
  const restoreFocus = useRef(false);

  // On a new page focus moves to the content, so that a screen reader reads it
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  // Compared with the previous address, because StrictMode runs effects twice
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      mainRef.current?.focus(); // works because <main> has tabIndex={-1} (below)
    }
  }, [pathname]); // only when the address changes (jumping to #content does not change pathname)

  // Opening and closing by the user is animated; closing because of the window width is not
  const changeNav = (open: boolean) => {
    setAnimate(true);
    setNavOpen(open);
  };
  const close = () => changeNav(false);

  const closeAndReturnFocus = () => {
    restoreFocus.current = true;
    changeNav(false);
  };

  // Esc closes the menu
  useEffect(() => {
    if (!navOpen) return; // the menu is closed, nothing to do

    closeButton.current?.focus(); // after opening, focus moves to the menu

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        restoreFocus.current = true;
        setAnimate(true);
        setNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);

    // A wider window has no slide-out menu, so its state is cleared and the page does not stay inert
    const query = window.matchMedia(MOBILE_MENU_QUERY);
    const onResize = () => {
      if (!query.matches) setNavOpen(false);
    };
    query.addEventListener('change', onResize);

    return () => {
      window.removeEventListener('keydown', onKey);
      query.removeEventListener('change', onResize);
    };
  }, [navOpen]); // the array says what the effect depends on: run again only when navOpen changes

  // The animation is switched off after 0.3 s (it takes 0.22 s)
  useEffect(() => {
    if (!animate) return;
    const timer = window.setTimeout(() => setAnimate(false), 300);
    return () => window.clearTimeout(timer);
  }, [animate]);

  // The menu has closed: focus returns to ☰
  useEffect(() => {
    if (!navOpen && restoreFocus.current) {
      restoreFocus.current = false;
      openButton.current?.focus();
    }
  }, [navOpen]);

  return (
    // nav-open – the menu is out; nav-animate – shortly after a click
    <div className={`shell${navOpen ? ' nav-open' : ''}${animate ? ' nav-animate' : ''}`}>
      {/* A link to skip the menu (visible only when using Tab) */}
      {/* inert: while the menu is open, focus cannot escape behind it */}
      <a className="skip-link" href="#content" inert={navOpen}>
        {t('Skip to content')}
      </a>

      {DemoBar && <Suspense fallback={<div className="demo-bar" />}><DemoBar /></Suspense>}

      <header className="topbar" inert={navOpen}>
        <button
          ref={openButton}
          type="button"
          className="icon-button"
          aria-label={t('Open menu')}
          aria-expanded={navOpen}
          aria-controls="main-menu"
          onClick={() => changeNav(true)}
        >
          <Icon name="menu" />
        </button>
        <Link to="/" className="brand">
          <Logo live />
        </Link>
        <AttentionBell />
        {/* "+" – a new expense in one tap on a phone */}
        {canSubmit && (
          <Link to="/expenses/new" className="icon-button topbar-add" aria-label={t('New expense')}>
            <Icon name="plus" />
            {/* On a narrow phone only the "+" is left */}
            <span className="topbar-add-text">{t('New expense')}</span>
          </Link>
        )}
      </header>

      {/* One line at the top on a computer, sliding out from the left on a phone */}
      <header className="app-header" id="main-menu">
        <div className="menu-head">
          <Link to="/" className="brand" onClick={close}>
            <Logo live />
          </Link>
          <button
            ref={closeButton}
            type="button"
            className="icon-button menu-close"
            aria-label={t('Close menu')}
            onClick={closeAndReturnFocus}
          >
            <Icon name="close" />
          </button>
        </div>

        <nav className="main-nav" aria-label={t('Main menu')}>
          {visibleMenu.map((group) => (
            // The group name for screen readers, although the bar does not show it
            <div className="nav-group" key={group.id} role="group" aria-labelledby={`nav-title-${group.id}`}>
              <p className="nav-title" id={`nav-title-${group.id}`}>
                {t(group.title)}
              </p>
              <div className="nav-items">
                {group.items.map((item) => (
                  // end: "/" and "/expenses" are active only on an exact match (otherwise somebody else's expense would highlight "My expenses")
                  <NavLink key={item.to} to={item.twin && pathname.startsWith(item.twin) ? item.twin : item.to} end={item.to === '/' || item.to === '/expenses'} className="menu-link" onClick={close}>
                    <span className="nav-mark" aria-hidden="true" />
                    <Icon name={item.icon} />
                    <span>{t(item.label)}</span>
                    {/* Words for a screen reader, a pill for the eyes */}
                    {(counts[item.to] ?? 0) > 0 && (
                      <span className="nav-count">
                        <span className="visually-hidden">{t(', waiting')} </span>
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
          <Link to="/expenses/new" className="button button-main menu-cta" onClick={close}>
            <Icon name="plus" /> <span className="cta-text">{t('New expense')}</span>
          </Link>
        )}

        <AttentionBell className="bell-desktop" />
        <HelpCircle place="bar" roles={roles} dropdown={helpInBar} />

        <UserMenu
          roles={roles}
          onNavigate={close}
          onHelp={() => {
            close();
            helpInCorner.toggle();
          }}
        />
      </header>

      {/* The dark background: a click closes the menu; it is not in the Tab order (there are ✕ and Esc) */}
      {navOpen && (
        <button type="button" className="backdrop" aria-hidden="true" tabIndex={-1} onClick={closeAndReturnFocus} />
      )}

      <ScrollRestoration />

      <div className="content" inert={navOpen}>
        {/* "Skip to content" leads here */}
        <main className="app-main" id="content" tabIndex={-1} ref={mainRef}>
          {/* Pages that are used rarely are loaded only when needed (React.lazy) */}
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>

        <ToastHost />
        <BusyIndicator />
        <footer className="app-footer">
          {/* The version, so that a bug report says which one it was */}
          <span>
            © {year} ExpenseFlow · v{__APP_VERSION__}
          </span>
          <Link to="/privacy">{t('Privacy notice')}</Link>
        </footer>
      </div>

      <HelpCircle place="corner" roles={roles} dropdown={helpInCorner} inert={navOpen} />
    </div>
  );
}
