import { statusLabels } from '../../lib/labels.ts';
import type { ExpenseStatus } from '../../api/types.ts';

// ============================================================================
// StatusTabs.tsx – būsenų „skirtukai“ su skaičiais: Visos 72 · Pateikta 28 · Patvirtinta 22 · Atmesta 8 · Apmokėta 14.
// Kodėl vietoj išskleidžiamo sąrašo: iškart matyti, kiek išlaidų kiekvienoje būsenoje (kur laukia darbo), ir pasirinkti
// užtenka vieno paspaudimo. Skaičiai atsižvelgia į KITUS filtrus (paiešką, darbuotoją…), todėl rodo, ką rastum paspaudęs.
//
// Tai ne tikri „tabs“ (nėra skirtingų skydelių), o vieno pasirinkimo grupė, todėl naudojame paprastus radijo mygtukus:
// naršyklė pati duoda klaviatūrą (rodyklės perjungia), grupės pavadinimą ir „pasirinkta“ būseną, nereikia ARIA „iš nulio“.
// ============================================================================
const order: readonly ExpenseStatus[] = ['Pateikta', 'Patvirtinta', 'Atmesta', 'Apmoketa'];

export function StatusTabs({
  value,
  counts,
  total,
  onChange,
}: {
  value: ExpenseStatus | '';
  counts: Record<ExpenseStatus, number>;
  total: number;
  onChange: (status: ExpenseStatus | '') => void;
}) {
  const tabs: { value: ExpenseStatus | ''; label: string; count: number }[] = [
    { value: '', label: 'Visos', count: total },
    ...order.map((status) => ({ value: status, label: statusLabels[status], count: counts[status] })),
  ];

  return (
    // fieldset + legend (paslėpta) – skaitytuvas pasako grupės pavadinimą „Būsena“
    <fieldset className="status-tabs">
      <legend className="visually-hidden">Būsena</legend>
      {tabs.map((tab) => (
        <label key={tab.value} className="status-tab">
          <input type="radio" name="status" className="visually-hidden" checked={value === tab.value} onChange={() => onChange(tab.value)} />
          <span className="status-tab-face">
            {tab.label} <span className="status-tab-count">{tab.count}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
