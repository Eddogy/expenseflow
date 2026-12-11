import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useRole } from '../auth/useAuth.ts';
import type { Role } from '../api/types.ts';
import { PageHeader } from './PageHeader.tsx';

// ============================================================================
// RequireRole.tsx – puslapio „sargas“: jei dabartinis vaidmuo neturi teisės į puslapį, vietoj jo rodomas „Prieiga
// draudžiama“ (specifikacija 5.2: kiti naudotojai nuorodos meniu nemato, o įvedę adresą ranka gauna šį pranešimą).
// Be jo darbuotojas, įrašęs /approvals, matytų vadovo eilę su svetimomis išlaidomis.
// Tai tik naršyklės patogumas: TIKRĄJĄ patikrą daro serveris (atsakymas 403), nes naršyklės kodą galima apeiti.
// Vaidmuo – prisijungusio naudotojo (auth/useAuth.ts).
// ============================================================================
export function RequireRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const role = useRole();
  if (roles.includes(role)) return children;
  return <AccessDenied />;
}

/** „Prieiga draudžiama“ – ta pati išvaizda kaip „Puslapis nerastas“ (NotFoundPage): sakinys ant fono, klaidos kodas
 *  ir vienas pagrindinis mygtukas atgal. Naudoja ir puslapiai, kuriems 403 grąžina pats serveris (PaymentsPage). */
export function AccessDenied() {
  return (
    <>
      <PageHeader title="Prieiga draudžiama" />
      <p>Šis puslapis skirtas kitam vaidmeniui. Jei manote, kad jums reikia prieigos, kreipkitės į administratorių.</p>
      {/* Kodas tas pats, kurį grąžintų serveris – kaip ir „404“ nerastame puslapyje */}
      <p className="muted">Klaidos kodas: 403</p>
      <Link to="/" className="btn btn-primary">
        Grįžti į pradžią
      </Link>
    </>
  );
}
