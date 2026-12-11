import { useQuery } from '@tanstack/react-query';
import { myDataQuery } from '../api/queries.ts';
import type { MyData } from '../api/types.ts';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { ExpenseTable } from '../features/expenses/ExpenseTable.tsx';
import { downloadJson } from '../lib/files.ts';
import { formatDate, formatDateTime, formatIban } from '../lib/format.ts';
import { roleLabels } from '../lib/labels.ts';

// P18: mano duomenys ir atsisiuntimas JSON (BDAR 15 ir 20 str.). API neturi id parametro, todėl svetimų gauti negalima.
export function MyDataPage() {
  const query = useQuery(myDataQuery());
  if (query.isPending) return <><PageHeader title="Mano duomenys" /><Loading /></>;
  if (query.isError) return <><PageHeader title="Mano duomenys" /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <MyDataView data={query.data} />;
}

// Serveris grąžina vaidmenis kaip tekstą; nežinomas vaidmuo rodomas kaip yra
const roleName = (role: string): string => (Object.hasOwn(roleLabels, role) ? roleLabels[role as keyof typeof roleLabels] : role);

function MyDataView({ data }: { data: MyData }) {
  const employee = data.employee;
  return (
    <>
      <PageHeader
        title="Mano duomenys"
        subtitle={`Paruošta ${formatDateTime(data.exportedAt)}`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => void downloadJson(data, 'mano-duomenys.json')}>
            Atsisiųsti JSON
          </button>
        }
      />

      {/* Vardas nekartojamas – jis jau matomas meniu juostoje */}
      <section className="facts" aria-label="Paskyra ir darbuotojo duomenys">
        <dl className="facts-list">
          <div>
            <dt>El. paštas</dt>
            <dd>{data.email || '–'}</dd>
          </div>
          <div>
            <dt>Vaidmenys</dt>
            <dd>{data.roles.length > 0 ? data.roles.map(roleName).join(', ') : 'nepriskirta'}</dd>
          </div>
          {employee && (
            <>
              <div>
                <dt>Telefonas</dt>
                <dd>{employee.phone}</dd>
              </div>
              <div>
                <dt>Pareigos, skyrius</dt>
                <dd>
                  {employee.position}, {employee.department}
                </dd>
              </div>
              {/* Savo IBAN matomas pilnas; kitų – tik buhalteriui ir administratoriui */}
              <div>
                <dt>IBAN</dt>
                <dd className="mono">{formatIban(employee.iban)}</dd>
              </div>
              <div>
                <dt>Įdarbintas</dt>
                <dd>{formatDate(employee.hireDate)}</dd>
              </div>
            </>
          )}
        </dl>
        {!employee && <p className="muted">Paskyra dar nesusieta su darbuotoju.</p>}
        <p className="field-hint">Jei pastebėjote netikslumų, kreipkitės į administratorių – duomenys bus ištaisyti.</p>
      </section>

      {/* Skaičius – tik kai išlaidų yra; „(0)“ ir „Išlaidų nėra“ sakytų tą patį */}
      <h2 className="section-title">
        Mano išlaidos {data.expenses.length > 0 && <span className="section-count">{data.expenses.length}</span>}
      </h2>
      <ExpenseTable items={data.expenses} empty="Išlaidų nėra." />
    </>
  );
}
