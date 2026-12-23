import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useRoles } from '../auth/useAuth.ts';
import type { Role } from '../api/types.ts';
import { PageHeader } from './PageHeader.tsx';

// Puslapio sargas: kitam vaidmeniui rodoma „Prieiga draudžiama“. Tai tik patogumas – tikrą patikrą daro serveris (403).
export function RequireRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const mine = useRoles();
  if (mine.some((r) => roles.includes(r))) return children;
  return <AccessDenied />;
}

/** „Prieiga draudžiama“ – kaip „Puslapis nerastas“; naudoja ir puslapiai, kuriems 403 grąžina serveris. */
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
