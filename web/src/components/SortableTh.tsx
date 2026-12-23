import { Icon } from './Icon.tsx';

// The header of a sortable column: <button> for the keyboard and aria-sort for screen readers.
interface SortableThProps {
  label: string;
  direction: 'asc' | 'desc' | null; // null – the table is not sorted by this column
  onSort: () => void;
  className?: string; // e.g. "num" for a column of numbers (aligned to the right)
}

export function SortableTh({ label, direction, onSort, className }: SortableThProps) {
  return (
    <th scope="col" className={className} aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : undefined}>
      <button type="button" className={direction === null ? 'th-sort' : 'th-sort is-active'} onClick={onSort}>
        {label}
        <Icon name={direction === 'asc' ? 'sortUp' : direction === 'desc' ? 'sortDown' : 'sortBoth'} className="th-sort-icon" />
      </button>
    </th>
  );
}
