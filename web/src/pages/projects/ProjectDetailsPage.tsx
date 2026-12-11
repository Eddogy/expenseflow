import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { projectQuery } from '../../api/queries.ts';
import { ActiveBadge } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { LinkedExpenses } from '../../features/catalog/LinkedExpenses.tsx';
import { BudgetMeter } from '../../features/projects/BudgetMeter.tsx';
import { useRole } from '../../auth/useAuth.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// ============================================================================
// ProjectDetailsPage.tsx – vieno projekto peržiūra (P14, adresas /projects/:id): duomenys, biudžeto panaudojimas ir
// projekto išlaidos. Kaip ir pardavėjai, projektas su išlaidomis netrinamas – tik deaktyvuojamas (R16); tai tikrina ir serveris (409). Duomenys – iš serverio (API).
// ============================================================================
export function ProjectDetailsPage() {
  const id = useIdParam();
  // Projektus tvarko tik buhalteris; administratorius juos tik peržiūri (P14), todėl mygtukų nemato
  const canEdit = useRole() === 'Buhalteris';
  const projectId = id ?? 0;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // enabled: neteisingam adresui (/projects/abc) užklausos nesiunčiame
  const query = useQuery({ ...projectQuery(projectId), enabled: id !== null });

  // Po pakeitimo „invaliduojame“ talpyklą: sąrašas ir šis puslapis atsisiunčia naujus duomenis
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['projects'] }), queryClient.invalidateQueries({ queryKey: ['project'] })]);

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/projects/{id}', { params: { path: { id: projectId } } })),
    onSuccess: async () => {
      await refresh();
      void navigate('/projects', { state: { flash: 'Projektas ištrintas.' } });
    },
  });

  const deactivate = useMutation({
    // PUT keičia visus laukus, todėl siunčiame esamus duomenis su isActive = false
    mutationFn: () => {
      const p = query.data;
      if (!p) throw new Error('Projektas neįkeltas.');
      return unwrap(
        api.PUT('/api/v1/projects/{id}', {
          params: { path: { id: projectId } },
          body: { code: p.code, name: p.name, clientName: p.clientName, budgetLimit: p.budgetLimit, startDate: p.startDate, endDate: p.endDate ?? null, isActive: false, managerId: p.managerId },
        }),
      );
    },
    onSuccess: async () => {
      await refresh();
      void navigate(`/projects/${projectId}`, { state: { flash: 'Projektas deaktyvuotas.' } });
    },
  });

  if (id === null) return <NotFoundPage />;
  if (query.isPending) return <Loading />;
  if (query.isError) {
    return query.error instanceof ApiError && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  const project = query.data;
  const actionError = remove.error ?? deactivate.error;

  return (
    <>
      <Link to="/projects" className="back-link">
        <span aria-hidden="true">←</span> Visi projektai
      </Link>

      <PageHeader
        title={`${project.code}`}
        subtitle={
          <>
            {project.name} · <ActiveBadge active={project.isActive} />
          </>
        }
        actions={
          canEdit && (
          <>
            <Link to={`/projects/${project.id}/edit`} className="btn btn-ghost">
              Taisyti
            </Link>
            {project.expenseCount === 0 ? (
              <ConfirmButton label="Ištrinti" question={`Ištrinti projektą ${project.code}? Šio veiksmo atšaukti negalima.`} disabled={remove.isPending} onConfirm={() => remove.mutate()} />
            ) : (
              project.isActive && (
                <ConfirmButton
                  label="Deaktyvuoti"
                  question={`Deaktyvuoti projektą ${project.code}? Jis turi išlaidų, todėl jo ištrinti negalima. Naujose išlaidose projektas nebebus siūlomas.`}
                  disabled={deactivate.isPending}
                  onConfirm={() => deactivate.mutate()}
                />
              )
            )}
          </>
          )
        }
      />
      {actionError && (
        <Notice kind="danger" title="Veiksmas nepavyko">
          {errorMessage(actionError)}
        </Notice>
      )}

      {/* Pagrindiniai duomenys – be kortelės: poros „pavadinimas virš reikšmės“ keliais stulpeliais */}
      <section className="facts">
        <dl className="facts-list">
          <div>
            <dt>Klientas</dt>
            <dd>{project.clientName}</dd>
          </div>
          <div>
            <dt>Atsakingas vadovas</dt>
            <dd>{project.managerName ?? '–'}</dd>
          </div>
          <div>
            <dt>Laikotarpis</dt>
            <dd>
              {formatDate(project.startDate)} – {project.endDate ? formatDate(project.endDate) : 'neterminuotas'}
            </dd>
          </div>
          <div>
            <dt>Biudžetas</dt>
            <dd>{formatMoney(project.budgetLimit)}</dd>
          </div>
          <div>
            <dt>Panaudota</dt>
            <dd>
              <BudgetMeter used={project.budgetUsed} limit={project.budgetLimit} />
            </dd>
          </div>
        </dl>
      </section>
      <p className="field-hint">Panaudota – patvirtintos ir apmokėtos išlaidos. Pateiktos ir atmestos į biudžetą neįskaičiuojamos.</p>

      {/* Kiek išlaidų – prie antraštės (anksčiau buvo ir duomenyse, ir lentelėje) */}
      <h2 className="section-title">
        Išlaidos <span className="section-count">{project.expenseCount}</span>
      </h2>
      <LinkedExpenses by="projectId" id={project.id} context="project" />
    </>
  );
}
