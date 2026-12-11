import { SearchField } from '../expenses/SearchField.tsx';
import type { Show } from '../../lib/useCatalogList.ts';

// ============================================================================
// CatalogFilters.tsx – paieškos laukas ir „Rodyti“ sąrašas, bendri pardavėjų, projektų ir darbuotojų sąrašams
// (parašyta vieną kartą, naudojama trijuose puslapiuose). Paieškos tekstas siunčiamas į adresą su 250 ms vėlavimu
// (žr. SearchField.tsx).
// ============================================================================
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
