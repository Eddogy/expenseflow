import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { projectQuery } from '../../api/queries.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { InactiveTag } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { LinkedExpenses } from '../../features/catalog/LinkedExpenses.tsx';
import { BudgetLeft } from '../../features/projects/BudgetLeft.tsx';
import { useRole } from '../../auth/useAuth.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// One project: its data, budget and expenses. A project with expenses cannot be deleted, only made inactive.
export function ProjectDetailsPage() {
  const { t } = useTranslation();
  const id = useIdParam();
  // Only the accountant manages projects; the administrator just looks and sees no buttons
  const canEdit = useRole() === 'Accountant';
  const projectId = id ?? 0;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // enabled: for a wrong address (/projects/abc) no request is sent
  const query = useQuery({ ...projectQuery(projectId), enabled: id !== null });

  // After a change the cache is invalidated: the list and this page load new data
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['projects'] }), queryClient.invalidateQueries({ queryKey: ['project'] })]);

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/projects/{id}', { params: { path: { id: projectId } } })),
    onSuccess: async () => {
      await refresh();
      void navigate('/projects', { state: { flash: t('Project deleted.') } });
    },
  });

  const deactivate = useMutation({
    // PUT changes all fields, so the current data is sent with isActive = false
    mutationFn: () => {
      const p = query.data;
      if (!p) throw new Error(t('The project is not loaded.'));
      return unwrap(
        api.PUT('/api/v1/projects/{id}', {
          params: { path: { id: projectId } },
          body: { code: p.code, name: p.name, clientName: p.clientName, budgetLimit: p.budgetLimit, startDate: p.startDate, endDate: p.endDate ?? null, isActive: false, managerId: p.managerId },
        }),
      );
    },
    onSuccess: async () => {
      await refresh();
      void navigate(`/projects/${projectId}`, { state: { flash: t('Project deactivated.') } });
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
      <BackLink to="/projects">{t('All projects')}</BackLink>

      <PageHeader
        title={project.code}
        subtitle={
          <>
            {project.name} <InactiveTag active={project.isActive} />
          </>
        }
        actions={
          canEdit && (
          <>
            <Link to={`/projects/${project.id}/edit`} className="button button-second">
              {t('Edit')}
            </Link>
            {project.expenseCount === 0 ? (
              <ConfirmButton label={t('Delete')} question={t('Delete project {{code}}? This cannot be undone.', { code: project.code })} disabled={remove.isPending} onConfirm={() => remove.mutate()} />
            ) : (
              project.isActive && (
                <ConfirmButton
                  label={t('Deactivate')}
                  question={t('Deactivate project {{code}}? It has expenses, so it cannot be deleted. It will no longer be offered for new expenses.', { code: project.code })}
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
        <Notice kind="danger" title={t('The action failed')}>
          {errorMessage(actionError)}
        </Notice>
      )}

      <div className="record">
        <section className="sheet record-sheet">
          <dl className="lines">
            <div>
              <dt>{t('Client')}</dt>
              <dd>{project.clientName}</dd>
            </div>
            <div>
              <dt>{t('Project manager')}</dt>
              <dd>{project.managerName ?? '–'}</dd>
            </div>
            <div>
              <dt>{t('Period')}</dt>
              <dd>
                {formatDate(project.startDate)} – {project.endDate ? formatDate(project.endDate) : t('no end date')}
              </dd>
            </div>
            <div>
              <dt>{t('Budget')}</dt>
              <dd>{formatMoney(project.budgetLimit)}</dd>
            </div>
            <div>
              <dt>{t('Used')}</dt>
              <dd>{formatMoney(project.budgetUsed)}</dd>
            </div>
            <div>
              <dt>{t('Left')}</dt>
              <dd>
                <BudgetLeft used={project.budgetUsed} limit={project.budgetLimit} />
              </dd>
            </div>
          </dl>
          <p className="field-hint">{t('Used means approved and paid expenses. Submitted and rejected ones are not counted.')}</p>
        </section>
        <section>
          <h2 className="record-title">
            {t('Expenses')} <span className="section-count">{project.expenseCount}</span>
          </h2>
          <LinkedExpenses by="projectId" id={project.id} context="project" />
        </section>
      </div>
    </>
  );
}
