import { Icon } from './Icon.tsx';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth.ts';
import { roleLabels } from '../lib/labels.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import type { Role } from '../api/types.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

// Naudotojo meniu (ratukas su inicialais): mano duomenys, tema, atsijungimas.
// Savas atidarymas (useDropdown), ne HTML popover – jo nepalaiko senesni iPhone. Telefone tas pats turinys
// rodomas ištraukiamo meniu apačioje.

const PANEL_ID = 'user-panel';

/** Vardas ir inicialai iš prisijungusio naudotojo (jei paskyra dar nesusieta su darbuotoju – pagal el. paštą). */
function usePerson(): { name: string; initials: string } {
  const { user } = useAuth();
  const name = user?.displayName ?? user?.email ?? 'Naudotojas';
  const parts = name.split(/[\s@.]+/).filter((p) => p.length > 0);
  const initials = parts.slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('');
  return { name, initials: initials || 'N' };
}

function AccountContent({ roles, onNavigate }: { roles: readonly Role[]; onNavigate: () => void }) {
  const person = usePerson();
  const { logout } = useAuth();
  return (
    <>
      <div className="account-head">
        <strong>{person.name}</strong>
        <span>{roles.map((r) => roleLabels[r]).join(', ') || 'Be vaidmens'}</span>
      </div>
      <Link to="/my-data" className="theme-toggle account-item" onClick={onNavigate}>
        <Icon name="user" />
        Mano duomenys
      </Link>
      <Link to="/password" className="theme-toggle account-item" onClick={onNavigate}>
        <Icon name="shield" />
        Keisti slaptažodį
      </Link>
      <ThemeToggle />
      {/* Atsijungus serveris pašalina slapuką, Guard nukreipia į /login */}
      <button type="button" className="theme-toggle account-logout" onClick={logout}>
        <Icon name="logout" />
        Atsijungti
      </button>
    </>
  );
}

export function UserMenu({ roles, onNavigate }: { roles: readonly Role[]; onNavigate: () => void }) {
  const person = usePerson();
  // Paspaudus nuorodą langelis užsidaro
  const { open, ref, toggle, close } = useDropdown();

  return (
    <>
      <div className="user-menu" ref={ref}>
        {/* Only the initials are visible; a screen reader hears the full name instead of them */}
        <button type="button" className="user-trigger" onClick={toggle} aria-expanded={open} aria-controls={PANEL_ID}>
          <span aria-hidden="true">{person.initials}</span>
          <span className="visually-hidden">Naudotojo meniu: {person.name}</span>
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
