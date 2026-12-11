import { SearchField } from '../expenses/SearchField.tsx';
import type { Show } from '../../lib/useCatalogList.ts';

// Paieška ir „Rodyti“ – bendri pardavėjų, projektų ir darbuotojų sąrašams.
export function CatalogFilters({
  search,
  show,
  placeholder,
  onSearch,
  onShow,
}: {
  search: string;
  show: Show;
  placeholder: string;
  onSearch: (text: string) => void;
  onShow: (show: Show) => void;
}) {
  return (
    <form className="filters" onSubmit={(e) => e.preventDefault()}>
      <SearchField value={search} onSearch={onSearch} placeholder={placeholder} />
      <label>
        Rodyti
        <select className="input" value={show} onChange={(e) => onShow(e.target.value as Show)}>
          <option value="all">Visus</option>
          <option value="active">Tik aktyvius</option>
          <option value="inactive">Tik neaktyvius</option>
        </select>
      </label>
    </form>
  );
}
