import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

/** Vendors and projects are opened rarely, so they share one item of the menu and are changed by these tabs. */
export function CatalogTabs() {
  const { t } = useTranslation();
  return (
    <nav className="status-tabs" aria-label={t('Lists')}>
      {([['/vendors', t('Vendors')], ['/projects', t('Projects')]] as const).map(([to, label]) => (
        <NavLink key={to} to={to} className="status-tab">
          <span className="status-tab-face">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
