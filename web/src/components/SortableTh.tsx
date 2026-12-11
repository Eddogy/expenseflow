// ============================================================================
// SortableTh.tsx – lentelės stulpelio antraštė, kurią paspaudus lentelė perrikiuojama (kaip Excel ar bet kurioje verslo
// programoje). Rodyklė rodo dabartinę kryptį: ↑ didėjimo, ↓ mažėjimo, ↕ – pagal šį stulpelį dar nerikiuota.
// Prieinamumas: antraštė yra tikras <button> (veikia klaviatūra), o aria-sort pasako ekrano skaitytuvui, kaip lentelė
// rikiuota („ascending“ / „descending“).
// ============================================================================
interface SortableThProps {
  label: string;
  direction: 'asc' | 'desc' | null; // null – lentelė pagal šį stulpelį nerikiuota
  onSort: () => void;
  className?: string; // pvz., „num“ skaičių stulpeliui (lygiuoja dešinėje)
}

export function SortableTh({ label, direction, onSort, className }: SortableThProps) {
  return (
    <th scope="col" className={className} aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : undefined}>
      <button type="button" className={direction === null ? 'th-sort' : 'th-sort is-active'} onClick={onSort}>
        {label}
        <span className="th-sort-icon" aria-hidden="true">
          {direction === 'asc' ? '↑' : direction === 'desc' ? '↓' : '↕'}
        </span>
      </button>
    </th>
  );
}
