import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth.ts';
import { roleLabel } from '../lib/labels.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import type { Role } from '../api/types.ts';
import { LanguageSwitch } from './LanguageSwitch.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

// The user menu: my data, password, language, theme, sign out.
// It opens with our own useDropdown and not HTML popover, which older iPhones do not support. On a phone the same content
// is at the bottom of the slide-out menu.

const PANEL_ID = 'user-panel';

/** The name of the signed-in user (the email if the account has no employee yet). */
function usePersonName(): string {
  const { t } = useTranslation();
  const { user } = useAuth();
  return user?.displayName ?? user?.email ?? t('User');
}

function AccountContent({ roles, onNavigate, onHelp }: { roles: readonly Role[]; onNavigate: () => void; onHelp?: () => void }) {
  const { t } = useTranslation();
  const name = usePersonName();
  const { user, logout } = useAuth();
  return (
    <>
      <div className="account-head">
        <strong>{name}</strong>
        <span>{roles.map(roleLabel).join(', ') || t('No role')}</span>
      </div>
      <Link to="/my-data" className="account-link" onClick={onNavigate}>
        <Icon name="user" />
        {t('My data')}
      </Link>
      {/* Whoever comes only with the company account has no password here */}
      {user?.hasPassword && (
        <Link to="/password" className="account-link" onClick={onNavigate}>
          <Icon name="shield" />
          {t('Change password')}
        </Link>
      )}
      {onHelp && (
        <button type="button" className="theme-toggle" onClick={onHelp}>
          <Icon name="question" />
          {t('Questions and answers')}
        </button>
      )}
      <div className="account-language">
        <Icon name="globe" />
        <span>{t('Language')}</span>
        <LanguageSwitch />
      </div>
      <ThemeToggle />
      {/* After signing out the server removes the cookie, and Guard sends to /login */}
      <button type="button" className="theme-toggle account-logout" onClick={logout}>
        <Icon name="logout" />
        {t('Sign out')}
      </button>
    </>
  );
}

/** onHelp opens the questions; only the menu of a phone needs it, a computer always shows the circle. */
export function UserMenu({ roles, onNavigate, onHelp }: { roles: readonly Role[]; onNavigate: () => void; onHelp: () => void }) {
  const { t } = useTranslation();
  const name = usePersonName();
  // A click on a link closes the panel
  const { open, ref, toggle, close } = useDropdown();

  return (
    <>
      <div className="user-menu" ref={ref}>
        {/* The first name is enough for the eyes; a screen reader hears the full name */}
        <button type="button" className="user-trigger" onClick={toggle} aria-expanded={open} aria-controls={PANEL_ID}>
          <span aria-hidden="true">{name.split(' ')[0]}</span>
          <Icon name="chevronDown" />
          <span className="visually-hidden">{t('User menu: {{name}}', { name: name })}</span>
        </button>
        <div id={PANEL_ID} hidden={!open} className="user-panel">
          <AccountContent roles={roles} onNavigate={close} />
        </div>
      </div>
      <div className="account-inline">
        <AccountContent roles={roles} onNavigate={onNavigate} onHelp={onHelp} />
      </div>
    </>
  );
}
