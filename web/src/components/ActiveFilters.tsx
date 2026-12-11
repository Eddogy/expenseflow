// Įjungtų filtrų žymės virš lentelės; kiekvieną galima nuimti atskirai.
export interface FilterChip {
  key: string;
  label: string; // pvz., „Pardavėjas“
  value: string; // pvz., „Circle K Kaunas Savanorių“
  onRemove: () => void;
}

export function ActiveFilters({ chips, onClear }: { chips: readonly FilterChip[]; onClear: () => void }) {
  if (chips.length === 0) return null;
  return (
    <ul className="chips" aria-label="Įjungti filtrai">
      {chips.map((chip) => (
        <li key={chip.key} className="chip">
          <span className="chip-label">{chip.label}:</span> {chip.value}
          {/* Skaitytuvas pasako, kurį filtrą nuima, o ne vien „✕“ */}
          <button type="button" className="chip-remove" aria-label={`Nuimti filtrą: ${chip.label} ${chip.value}`} onClick={chip.onRemove}>
            <span aria-hidden="true">✕</span>
          </button>
        </li>
      ))}
      {/* „Išvalyti viską“ – tik kai filtrų bent du */}
      {chips.length > 1 && (
        <li>
          <button type="button" className="chip-clear" onClick={onClear}>
            Išvalyti viską
          </button>
        </li>
      )}
    </ul>
  );
}
