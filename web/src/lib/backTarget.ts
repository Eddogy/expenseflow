// Nuoroda „Atgal“ veda ten, iš kur atėjai (su filtrais); priimami tik leidžiami adresai.

export interface BackTarget {
  to: string;
  label: string;
}

// Istorijos būseną gali pakeisti bet kas, todėl grįžti leidžiama tik į šiuos puslapius.
const allowed = new Map([
  ['/', 'Pradžia'],
  ['/expenses', 'Mano išlaidos'],
  ['/all-expenses', 'Visos išlaidos'],
  ['/approvals', 'Tvirtinimo eilė'],
  ['/payments', 'Apmokėjimai'],
  ['/reports/monthly', 'Mėnesio ataskaita'],
]);

// Pardavėjo, projekto ar darbuotojo peržiūra (/vendors/12): adresas su numeriu, todėl tikrinamas atskira išraiška
const catalogPages: Record<string, string> = { vendors: 'Pardavėjas', projects: 'Projektas', employees: 'Darbuotojas' };
const catalogPath = /^\/(vendors|projects|employees)\/[1-9][0-9]{0,8}$/;

const fallback: BackTarget = { to: '/expenses', label: 'Mano išlaidos' };

// Užklausos dalis (po „?“): tik raidės, skaitmenys ir kelios įprastos rašybos ženklai; be „#“, tarpų, brūkšnių atgal.
const safeQuery = /^(\?[\w\-.%=&+:,~]*)?$/;

/** Nuorodos būsena „iš kur atėjai“: <Link to="/expenses/5" state={cameFrom(location)}> */
export function cameFrom(location: { pathname: string; search: string }): { from: string } {
  return { from: location.pathname + location.search };
}

/** Saugus „atgal“ adresas iš nuorodos būsenos; kitaip – fallbackTo. */
export function readBackTarget(state: unknown, fallbackTo: BackTarget = fallback): BackTarget {
  if (typeof state !== 'object' || state === null || !('from' in state) || typeof state.from !== 'string') return fallbackTo;

  const cut = state.from.indexOf('?');
  const path = cut === -1 ? state.from : state.from.slice(0, cut);
  const query = cut === -1 ? '' : state.from.slice(cut);

  const catalog = catalogPath.exec(path);
  const label = allowed.get(path) ?? (catalog ? catalogPages[catalog[1] ?? ''] : undefined);
  if (label === undefined || query.length > 400 || !safeQuery.test(query)) return fallbackTo;
  return { to: path + query, label };
}
