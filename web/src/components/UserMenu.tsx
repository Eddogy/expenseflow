import { Icon } from './Icon.tsx';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth.ts';
import { roleLabels } from '../lib/labels.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import type { Role } from '../api/types.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

// ============================================================================
// UserMenu.tsx – naudotojo meniu viršutinėje juostoje dešinėje (vietoj to, kad „Mano duomenys“ ir tema užimtų
// vietos pagrindiniame meniu): ratukas su inicialais atidaro langelį su asmeniniais dalykais ir atsijungimu. Pagrindinis
// meniu lieka tik darbui; tai, kas susiję su pačiu naudotoju, – čia (kaip daro dauguma verslo programų).
//
// Langelį atidaro ir uždaro savas kodas (useDropdown: paspaudus ratuką, Esc ar bet kur kitur), o ne HTML „popover“
// atributas – jo nepalaiko iOS 16 ir senesni iPhone. Telefone to langelio nėra: tas pats turinys
// rodomas ištraukiamo meniu apačioje (CSS paslepia vieną ar kitą pagal ekrano plotį).
// ============================================================================

const PANEL_ID = 'user-panel';

/** Vardas ir inicialai iš prisijungusio naudotojo (jei paskyra dar nesusieta su darbuotoju – pagal el. paštą). */
function usePerson(): { name: string; initials: string } {
  const { user } = useAuth();
  const name = user?.displayName ?? user?.email ?? 'Naudotojas';
  const parts = name.split(/[\s@.]+/).filter((p) => p.length > 0);
  const initials = parts.slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('');
  return { name, initials: initials || 'N' };
}

// Langelio turinys – tas pats ir kompiuteryje (langelis), ir telefone (ištraukiamo meniu apačia)
function AccountContent({ role, onNavigate }: { role: Role; onNavigate: () => void }) {
  const person = usePerson();
  const { logout } = useAuth();
  return (
    <>
      <div className="account-head">
        <strong>{person.name}</strong>
        <span>Vaidmuo: {roleLabels[role]}</span>
      </div>
      {/* Visi trys punktai – vienodi: ikona ir tekstas per visą plotį */}
      <Link to="/my-data" className="theme-toggle account-item" onClick={onNavigate}>
        <Icon name="user" />
        Mano duomenys
      </Link>
      <ThemeToggle />
      {/* Atsijungus serveris pašalina slapuką, o Guard (žr. App.tsx) nukreipia į /login */}
      {/* Toks pat meniu punktas kaip kiti (ne atskiras šviesus mygtukas): per visą plotį, su ikona, atskirtas linija */}
      <button type="button" className="theme-toggle account-logout" onClick={logout}>
        <Icon name="logout" />
        Atsijungti
      </button>
    </>
  );
}

export function UserMenu({ role, onNavigate }: { role: Role; onNavigate: () => void }) {
  const person = usePerson();
  // Paspaudus nuorodą langelis užsidaro (kitaip liktų atidarytas ant naujo puslapio)
  const { open, ref, toggle, close } = useDropdown();

  return (
    <>
      <div className="user-menu" ref={ref}>
        {/* onClick – atidaro / uždaro langelį; aria-label – nes rodomi tik inicialai */}
        <button type="button" className="user-trigger" onClick={toggle} aria-expanded={open} aria-controls={PANEL_ID} aria-label={`Naudotojo meniu: ${person.name}`}>
          {person.initials}
        </button>
        <div id={PANEL_ID} hidden={!open} className="user-panel">
          <AccountContent role={role} onNavigate={close} />
        </div>
      </div>
      {/* Telefonas: tas pats turinys be langelio – ištraukiamo meniu apačioje */}
      <div className="account-inline">
        <AccountContent role={role} onNavigate={onNavigate} />
      </div>
    </>
  );
}
