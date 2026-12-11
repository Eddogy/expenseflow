import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { vendorQuery } from '../../api/queries.ts';
import { errorMessage } from '../../api/errors.ts';
import { ActiveBadge } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { LinkedExpenses } from '../../features/catalog/LinkedExpenses.tsx';
import { useRole } from '../../auth/useAuth.ts';
import { categoryLabels } from '../../lib/labels.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// ============================================================================
// VendorDetailsPage.tsx – vieno pardavėjo peržiūra (adresas /vendors/:id). Duomenys – iš serverio (API).
// Taisyklė: pardavėjas, kurį jau naudoja išlaidos, NETRINAMAS – tik deaktyvuojamas (išlaidų istorija turi išlikti su
// pardavėjo pavadinimu); ištrinti galima tik tokį, kurio išlaidų nėra – tai tikrina ir serveris (409). Patvirtinimo langas
// prieš negrįžtamą veiksmą – ConfirmButton.
// Pardavėjo išlaidų sąrašas dar rodomas iš pavyzdinių duomenų: išlaidos bus prijungtos prie serverio vėliau.
// ============================================================================
export function VendorDetailsPage() {
  const id = useIdParam();
  const vendorId = id ?? 0;
  // Pardavėjus tvarko tik buhalteris; administratorius juos tik peržiūri, todėl mygtukų nemato (prisijungimas – vėliau)
  const canEdit = useRole() === 'Buhalteris';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // enabled: neteisingam adresui (/vendors/abc) užklausos nesiunčiame
  const query = useQuery({ ...vendorQuery(vendorId), enabled: id !== null });

  // Po pakeitimo „invaliduojame“ talpyklą: sąrašas ir šis puslapis atsisiunčia naujus duomenis
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['vendors'] }), queryClient.invalidateQueries({ queryKey: ['vendor'] })]);

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/vendors/{id}', { params: { path: { id: vendorId } } })),
    onSuccess: async () => {
      await refresh();
      void navigate('/vendors', { state: { flash: 'Pardavėjas ištrintas.' } });
    },
  });

  const deactivate = useMutation({
    // PUT keičia visus laukus, todėl siunčiame esamus duomenis su isActive = false
    mutationFn: () => {
      const v = query.data;
      if (!v) throw new Error('Pardavėjas neįkeltas.');
      return unwrap(
        api.PUT('/api/v1/vendors/{id}', {
          params: { path: { id: vendorId } },
          body: { name: v.name, vatCode: v.vatCode, companyCode: v.companyCode, city: v.city, category: v.category, isActive: false },
        }),
      );
    },
    onSuccess: async () => {
      await refresh();
      void navigate(`/vendors/${vendorId}`, { state: { flash: 'Pardavėjas deaktyvuotas.' } });
    },
  });

  if (id === null) return <NotFoundPage />;
  if (query.isPending) return <Loading />;
  if (query.isError) {
    // 404 – tokio pardavėjo nėra: rodome įprastą „Puslapis nerastas“
    return 'status' in query.error && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  const vendor = query.data;
  const actionError = remove.error ?? deactivate.error;

  return (
    <>
      <Link to="/vendors" className="back-link">
        <span aria-hidden="true">←</span> Visi pardavėjai
      </Link>

      <PageHeader
        title={vendor.name}
        subtitle={<ActiveBadge active={vendor.isActive} />}
        actions={
          canEdit && (
            <>
              <Link to={`/vendors/${vendor.id}/edit`} className="btn btn-ghost">
                Taisyti
              </Link>
              {vendor.expenseCount === 0 ? (
                <ConfirmButton
                  label="Ištrinti"
                  question={`Ištrinti pardavėją „${vendor.name}“? Šio veiksmo atšaukti negalima.`}
                  disabled={remove.isPending}
                  onConfirm={() => remove.mutate()}
                />
              ) : (
                vendor.isActive && (
                  <ConfirmButton
                    label="Deaktyvuoti"
                    question={`Deaktyvuoti pardavėją „${vendor.name}“? Jis turi išlaidų, todėl jo ištrinti negalima. Naujose išlaidose jis nebebus siūlomas.`}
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
            <dt>PVM mokėtojo kodas</dt>
            <dd className="mono">{vendor.vatCode}</dd>
          </div>
          <div>
            <dt>Įmonės kodas</dt>
            <dd className="mono">{vendor.companyCode}</dd>
          </div>
          <div>
            <dt>Miestas</dt>
            <dd>{vendor.city}</dd>
          </div>
          <div>
            <dt>Kategorija</dt>
            <dd>{categoryLabels[vendor.category]}</dd>
          </div>
        </dl>
      </section>

      {/* Kiek išlaidų – prie antraštės (anksčiau buvo ir duomenyse, ir lentelėje) */}
      <h2 className="section-title">
        Išlaidos <span className="section-count">{vendor.expenseCount}</span>
      </h2>
      <LinkedExpenses by="vendorId" id={vendor.id} context="vendor" />
    </>
  );
}
