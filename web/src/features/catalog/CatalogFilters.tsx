import { useTranslation } from 'react-i18next';
import { SearchField } from '../expenses/SearchField.tsx';
import type { Show } from '../../lib/useCatalogList.ts';

// Search and "Show": shared by the lists of vendors, projects and employees.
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
  const { t } = useTranslation();
  return (
    <form className="filters" onSubmit={(e) => e.preventDefault()}>
      <SearchField value={search} onSearch={onSearch} placeholder={placeholder} />
      <label>
        {t('Show')}
        <select className="input" value={show} onChange={(e) => onShow(e.target.value as Show)}>
          <option value="all">{t('Everything')}</option>
          <option value="active">{t('Only active')}</option>
          <option value="inactive">{t('Only inactive')}</option>
        </select>
      </label>
    </form>
  );
}
