import { NavLink } from 'react-router';
import { useTranslation } from 'react-i18next';

/** A new expense is one of two: something was bought and there is a document, or a trip is paid by the day. */
export function ExpenseKind() {
  const { t } = useTranslation();
  return (
    <nav className="kinds" aria-label={t('What to submit')}>
      <NavLink to="/expenses/new" end replace>{t('Purchase')}</NavLink>
      <NavLink to="/expenses/new/trip" replace>{t('Per diem')}</NavLink>
    </nav>
  );
}
