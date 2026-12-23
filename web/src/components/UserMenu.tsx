import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth.ts';
import { roleLabel } from '../lib/labels.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import type { Role } from '../api/types.ts';
import { LanguageSwitch } from './LanguageSwitch.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

// The user menu (a circle with initials): my data, theme, sign out.
// It opens with our own useDropdown and not HTML popover, which older iPhones do not support. On a phone the same content
// is at the bottom of the slide-out menu.

const PANEL_ID = 'user-panel';

/** The name and initials of the signed-in user (from the email if the account has no employee yet). */
function usePerson(): { name: string; initials: string } {
  const { t } = useTranslation();
  const { user } = useAuth();
  const name = user?.displayName ?? user?.email ?? t('User');
  const parts = name.split(/[\s@.]+/).filter((p) => p.length > 0);
  const initials = parts.slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('');
  return { name, initials: initials || 'N' };
}

function AccountContent({ roles, onNavigate }: { roles: readonly Role[]; onNavigate: () => void }) {
  const { t } = useTranslation();
  const person = usePerson();
  const { logout } = useAuth();
  return (
    <>
      <div className="account-head">
        <strong>{person.name}</strong>
        <span>{roles.map(roleLabel).join(', ') || t('No role')}</span>
      </div>
      <Link to="/my-data" className="theme-toggle account-item" onClick={onNavigate}>
        <Icon name="user" />
        {t('My data')}
      </Link>
      <Link to="/password" className="theme-toggle account-item" onClick={onNavigate}>
        <Icon name="shield" />
        {t('Change password')}
      </Link>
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

export function UserMenu({ roles, onNavigate }: { roles: readonly Role[]; onNavigate: () => void }) {
  const { t } = useTranslation();
  const person = usePerson();
  // A click on a link closes the panel
  const { open, ref, toggle, close } = useDropdown();

  return (
    <>
      <div className="user-menu" ref={ref}>
        {/* Only the initials are visible; a screen reader hears the full name instead of them */}
        <button type="button" className="user-trigger" onClick={toggle} aria-expanded={open} aria-controls={PANEL_ID}>
          <span aria-hidden="true">{person.initials}</span>
          <span className="visually-hidden">{t('User menu: {{name}}', { name: person.name })}</span>
        </button>
        <div id={PANEL_ID} hidden={!open} className="user-panel">
          <AccountContent roles={roles} onNavigate={close} />
        </div>
      </div>
      <div className="account-inline">
        <AccountContent roles={roles} onNavigate={onNavigate} />
      </div>
    </>
  );
}
