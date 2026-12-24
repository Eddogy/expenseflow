import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { myDataQuery } from '../api/queries.ts';
import type { MyData } from '../api/types.ts';
import { Email } from '../components/Email.tsx';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { PhoneApp } from '../features/account/PhoneApp.tsx';
import { ExpenseTable } from '../features/expenses/ExpenseTable.tsx';
import { downloadJson } from '../lib/files.ts';
import { formatDate, formatDateTime, formatIban } from '../lib/format.ts';
import { roleLabel } from '../lib/labels.ts';

// My data and its download as JSON (GDPR, articles 15 and 20). The API has no id parameter, so other people's data cannot be asked for.
export function MyDataPage() {
  const { t } = useTranslation();
  const query = useQuery(myDataQuery());
  if (query.isPending) return <><PageHeader title={t('My data')} /><Loading /></>;
  if (query.isError) return <><PageHeader title={t('My data')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <MyDataView data={query.data} />;
}

function MyDataView({ data }: { data: MyData }) {
  const { t } = useTranslation();
  const employee = data.employee;
  return (
    <>
      <PageHeader
        title={t('My data')}
        subtitle={t('Prepared {{exportedAt}}', { exportedAt: formatDateTime(data.exportedAt) })}
        actions={
          <button type="button" className="button button-main" onClick={() => void downloadJson(data, t('my-data.json'))}>
            {t('Download JSON')}
          </button>
        }
      />

      <div className="record">
        {/* The name is not repeated: it is already in the menu bar */}
        <section className="sheet record-sheet" aria-label={t('Account and employee data')}>
          <dl className="lines">
            <div>
              <dt>{t('Email')}</dt>
              <dd>{data.email ? <Email address={data.email} /> : '–'}</dd>
            </div>
            <div>
              <dt>{t('Roles')}</dt>
              <dd>{data.roles.length > 0 ? data.roles.map(roleLabel).join(', ') : t('no role yet')}</dd>
            </div>
            {employee && (
              <>
                <div>
                  <dt>{t('Phone')}</dt>
                  <dd>{employee.phone || '–'}</dd>
                </div>
                <div>
                  <dt>{t('Position, department')}</dt>
                  <dd>
                    {employee.position}, {employee.department}
                  </dd>
                </div>
                {/* People see their own IBAN in full; others' IBANs are seen only by the accountant and the administrator */}
                <div>
                  <dt>{t('IBAN')}</dt>
                  <dd className="mono">{formatIban(employee.iban) || '–'}</dd>
                </div>
                <div>
                  <dt>{t('Hired')}</dt>
                  <dd>{employee.hireDate ? formatDate(employee.hireDate) : '–'}</dd>
                </div>
              </>
            )}
          </dl>
          {!employee && <p className="muted">{t('The account is not linked to an employee yet.')}</p>}
          <p className="field-hint">{t('If something is wrong, tell your administrator and it will be corrected.')}</p>
          {employee && <PhoneApp />}
        </section>
        <section>
          {/* The number is shown only when there are expenses; "(0)" and "No expenses" would say the same */}
          <h2 className="record-title">
            {t('My expenses')} {data.expenses.length > 0 && <span className="section-count">{data.expenses.length}</span>}
          </h2>
          <ExpenseTable items={data.expenses} empty={t('No expenses.')} />
        </section>
      </div>
    </>
  );
}
