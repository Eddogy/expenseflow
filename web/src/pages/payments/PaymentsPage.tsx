import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { paymentsQuery } from '../../api/queries.ts';
import type { PaymentItem } from '../../api/types.ts';
import { usePersonId } from '../../auth/useAuth.ts';
import { ActiveFilters, type FilterChip } from '../../components/ActiveFilters.tsx';
import { WarningList } from '../../components/Badges.tsx';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Combobox } from '../../components/Combobox.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { AccessDenied } from '../../components/RequireRole.tsx';
import { FilterPanel } from '../../features/expenses/FilterPanel.tsx';
import { BankPayBar } from '../../features/payments/BankPayment.tsx';
import { SearchField } from '../../features/expenses/SearchField.tsx';
import { countPaymentFilters, filterPayments, totalCents, type PaymentFilters, type PaymentSort } from '../../features/payments/filterPayments.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatDateTime, formatIban, formatMoney } from '../../lib/format.ts';
import { parseId } from '../../lib/params.ts';

// ============================================================================
// PaymentsPage.tsx – „Apmokėjimai“ (P12, naudojimo atvejis UC7, vaidmuo B1 – buhalteris). Čia buhalteris mato vadovo
// PATVIRTINTAS išlaidas, kurių dar neapmokėjo. Įprastas būdas – pažymėti varnelėmis ir „Apmokėti per banką“: sistema
// pati siunčia pavedimus į banką ir įrašo banko grąžintus mokėjimo numerius (BankPayment.tsx). Atsarginis būdas – ranka
// įrašyti mokėjimo numerį eilutėje (pvz., kai sumokėta ne per sistemą).
// Duomenis atsiunčia serveris (GET /api/v1/payments). Taisyklės (tikrina serveris): R7 (apmokėti galima tik „Patvirtinta“),
// R11 (keturių akių principas: neapmokėsi savo išlaidos ir tos, kurią pats patvirtinai), R17 (jei išlaidą tuo metu pakeitė
// kitas naudotojas – 409). Mokėjimo numerio formatą (regex) irgi tikrina serveris, o klaida rodoma prie lauko.
// Paieška, filtrai ir rikiavimas – naršyklėje (filterPayments.ts), laikomi ADRESE, todėl išlieka grįžus iš išlaidos.
// ============================================================================
export function PaymentsPage() {
  const query = useQuery(paymentsQuery());
  if (query.isPending) return <><PageHeader title="Apmokėjimai" /><Loading /></>;
  // 403: paprastas vadovas (ne direktorius) – kaip ir kitiems nepriklausantiems vaidmenims, „Prieiga draudžiama“
  if (query.error instanceof ApiError && query.error.status === 403) return <AccessDenied />;
  if (query.isError) return <><PageHeader title="Apmokėjimai" /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <PaymentsView items={query.data} />;
}

const sortLabels: Record<PaymentSort, string> = {
  oldest: 'Seniausios pirmos',
  newest: 'Naujausios pirmos',
  amountDesc: 'Didžiausia suma',
  amountAsc: 'Mažiausia suma',
};
const isSort = (v: string | null): v is PaymentSort => v !== null && v in sortLabels;

/** Filtrai iš adreso (?q=…&emp=…) ir jų keitimas. replace: true – paieškos raidės nekuria naujų „Atgal“ žingsnių. */
function usePaymentFilters() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort');
  const filters: PaymentFilters = {
    search: params.get('q') ?? '',
    employeeId: parseId(params.get('emp') ?? ''),
    payableOnly: params.get('mine') === '1',
    warningsOnly: params.get('warn') === '1',
    sort: isSort(sort) ? sort : 'oldest',
  };

  const update = (patch: Partial<PaymentFilters>) => {
    const next = { ...filters, ...patch };
    const p = new URLSearchParams();
    // Į adresą rašome tik tai, kas nustatyta – „tuščias“ adresas lieka trumpas
    if (next.search.trim() !== '') p.set('q', next.search);
    if (next.employeeId !== null) p.set('emp', String(next.employeeId));
    if (next.payableOnly) p.set('mine', '1');
    if (next.warningsOnly) p.set('warn', '1');
    if (next.sort !== 'oldest') p.set('sort', next.sort);
    setParams(p, { replace: true });
  };
  const clear = () => setParams(new URLSearchParams(), { replace: true });
  return { filters, update, clear };
}

function PaymentsView({ items }: { items: readonly PaymentItem[] }) {
  const location = useLocation(); // išlaidos puslapis pagal tai žinos, kur grąžinti (lib/backTarget.ts) – kartu ir su filtrais adrese
  const personId = usePersonId();
  const { filters, update, clear } = usePaymentFilters();

  // Darbuotojų sąrašas filtrui – tik tie, kurių išlaidos laukia apmokėjimo
  const employeeOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of items) map.set(p.employeeId, p.employeeName);
    return [...map].map(([id, name]) => ({ value: String(id), label: name })).sort((a, b) => a.label.localeCompare(b.label, 'lt'));
  }, [items]);

  const shown = filterPayments(items, filters);
  // Antraštėje – tik tos, kurias šis žmogus GALI apmokėti (be filtrų): tas pats skaičius kaip meniu ir „Pradžioje“.
  // Savo išlaida sąraše lieka su paaiškinimu, bet į „laukia apmokėjimo“ neįskaičiuojama – ją apmoka kitas
  const toPay = items.filter((p) => p.canPay);

  // Varnelės „apmokėti per banką“: pažymėtų numeriai. Skaičiuojamos tik RODOMOS ir galimos apmokėti išlaidos, todėl
  // pakeitus filtrą paslėpta išlaida į banką netyčia neišsiųs
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set());
  const payable = shown.filter((p) => p.canPay);
  const selected = payable.filter((p) => selectedIds.has(p.id));
  const allSelected = payable.length > 0 && selected.length === payable.length;
  const toggle = (id: number, on: boolean) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const toggleAll = (on: boolean) => setSelectedIds(on ? new Set(payable.map((p) => p.id)) : new Set());

  const employeeName = employeeOptions.find((o) => o.value === String(filters.employeeId))?.label ?? '';

  // Įjungtų filtrų žymės virš lentelės – kiekvieną galima nuimti atskirai
  const chips: FilterChip[] = [];
  if (filters.search.trim() !== '') chips.push({ key: 'q', label: 'Paieška', value: filters.search, onRemove: () => update({ search: '' }) });
  if (filters.employeeId !== null) chips.push({ key: 'emp', label: 'Darbuotojas', value: employeeName, onRemove: () => update({ employeeId: null }) });
  if (filters.payableOnly) chips.push({ key: 'mine', label: 'Rodoma', value: 'tik galimos apmokėti', onRemove: () => update({ payableOnly: false }) });
  if (filters.warningsOnly) chips.push({ key: 'warn', label: 'Rodoma', value: 'tik su įspėjimais', onRemove: () => update({ warningsOnly: false }) });

  return (
    <>
      <PageHeader
        title="Apmokėjimai"
        subtitle={toPay.length === 0 ? 'Patvirtintos išlaidos, laukiančios apmokėjimo' : `Laukia apmokėjimo: ${toPay.length}, iš viso ${formatMoney(totalCents(toPay) / 100)}`}
        actions={
          // Pagrindinis puslapio veiksmas visada matomas (anksčiau apie mokėjimą per banką sužinodavai tik pažymėjęs eilutę).
          // Paspaudus pažymimos VISOS rodomos išlaidos, kurias šis žmogus gali apmokėti (paisant filtrų), ir apačioje
          // atsiranda juosta su suma: nereikalingas galima atžymėti, o siunčiama tik patvirtinus – atsitiktinai nieko neišeina.
          payable.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={() => setSelectedIds(new Set(payable.map((d) => d.id)))}>
              <Icon name="wallet" />
              Apmokėti per banką
            </button>
          )
        }
      />

      {items.length === 0 ? (
        <Empty>Visos patvirtintos išlaidos apmokėtos. Kai vadovai patvirtins naujų, jos atsiras čia.</Empty>
      ) : (
        <>
          {/* Telefone filtrai paslėpti už mygtuko „Filtrai“ (skaičius ant jo – kiek įjungta) */}
          <FilterPanel activeCount={countPaymentFilters(filters)}>
            <form className="filters" aria-label="Apmokėjimų filtrai" onSubmit={(e) => e.preventDefault()}>
              <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder="Nr., darbuotojas, IBAN, pardavėjas" />
              <Combobox label="Darbuotojas" value={filters.employeeId === null ? '' : String(filters.employeeId)} options={employeeOptions} onChange={(value) => update({ employeeId: parseId(value) })} />
              <label>
                Rikiuoti
                <select className="input" value={filters.sort} onChange={(e) => update({ sort: isSort(e.target.value) ? e.target.value : 'oldest' })}>
                  {Object.entries(sortLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="checkbox filters-check">
                <input type="checkbox" checked={filters.payableOnly} onChange={(e) => update({ payableOnly: e.target.checked })} />
                Tik galimos apmokėti
              </label>
              <label className="checkbox filters-check">
                <input type="checkbox" checked={filters.warningsOnly} onChange={(e) => update({ warningsOnly: e.target.checked })} />
                Tik su įspėjimais
              </label>
            </form>
          </FilterPanel>

          <ActiveFilters chips={chips} onClear={clear} />

          {/* Kiek rasta ir už kiek – buhalteriui svarbu žinoti, kokią sumą pervesti; skaitytuvas praneša pakeitus filtrą */}
          <p className="queue-count" aria-live="polite">
            {/* Kiek iš viso – jau antraštėje; čia tik filtruojant (tuščias <p> lieka – kad skaitytuvas praneštų pasikeitus) */}
            {shown.length === items.length ? '' : `Rasta ${shown.length} iš ${items.length}, suma ${formatMoney(totalCents(shown) / 100)}`}
          </p>

          {/* Apmokėjimas per banką: pažymėjus eilutes apačioje atsiranda juosta; sistema pati siunčia pavedimus ir įrašo
              banko numerius, o rezultatas parodomas pranešimu apačioje (žr. BankPayment.tsx) */}
          <BankPayBar selected={selected} onClear={() => setSelectedIds(new Set())} onDone={() => setSelectedIds(new Set())} />

          {shown.length === 0 ? (
            <Empty>Pagal pasirinktus filtrus išlaidų nerasta. Pakeiskite arba išvalykite filtrus.</Empty>
          ) : (
          <div className="table-wrap" role="region" aria-label="Apmokėjimų lentelė">
            <table className="data table-cards">
              <thead>
                <tr>
                  {/* Antraštės varnelė – pažymi visas rodomas išlaidas, kurias šis žmogus gali apmokėti */}
                  <th scope="col" className="check-col">
                    <input
                      type="checkbox"
                      aria-label="Pažymėti visas rodomas išlaidas"
                      checked={allSelected}
                      disabled={payable.length === 0}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </th>
                  <th scope="col">Nr.</th>
                  <th scope="col">Data</th>
                  <th scope="col">Darbuotojas</th>
                  <th scope="col">IBAN</th>
                  <th scope="col">Patvirtino</th>
                  <th scope="col" className="num">
                    Suma
                  </th>
                  <th scope="col">Įspėjimai</th>
                  <th scope="col">Ranka</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <ClickableRow key={d.id} to={`/expenses/${d.id}`} state={cameFrom(location)}>
                    {/* Varnelė tik tai išlaidai, kurią šis žmogus gali apmokėti (R11); jos paspaudimas eilutės neatidaro */}
                    <td className="check-col" data-label="Per banką">
                      {d.canPay && (
                        <input type="checkbox" aria-label={`Pažymėti išlaidą #${d.id} apmokėjimui per banką`} checked={selectedIds.has(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
                      )}
                    </td>
                    <td data-label="Nr.">
                      <Link to={`/expenses/${d.id}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${d.id}`}>
                        #{d.id}
                      </Link>
                    </td>
                    <td className="nowrap" data-label="Data">{formatDate(d.expenseDate)}</td>
                    <td data-label="Darbuotojas">{d.employeeName}</td>
                    {/* IBAN – mono šriftu ir grupėmis po 4, kad būtų lengva palyginti su banko pavedimu */}
                    <td className="iban" data-copy data-label="IBAN">{formatIban(d.iban)}</td>
                    <td data-label="Patvirtino">
                      {/* <div> – telefone langelis yra tinklelis (žyma + turinys); be jo data nukristų po žyma, o ne po vardu */}
                      <div>
                        {d.approverName ?? '–'}
                        <span className="muted block">{d.approvedAt ? formatDateTime(d.approvedAt) : ''}</span>
                      </div>
                    </td>
                    <td className="num" data-label="Suma">{formatMoney(d.amount)}</td>
                    <td data-label="Įspėjimai">
                      <WarningList warnings={d.warnings} />
                    </td>
                    <td data-label="Ranka">
                      {d.canPay ? (
                        <PayForm item={d} />
                      ) : (
                        // R11: šios išlaidos šis žmogus apmokėti negali
                        <span className="muted">
                          {d.employeeId === personId ? 'Jūsų išlaida – ją pažymi apmokėta kitas apmokėtojas.' : 'Šios išlaidos apmokėti negalite: ją patvirtinote jūs.'}
                        </span>
                      )}
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
          )}
          <p className="field-hint">
            Įprastai – „Apmokėti per banką“: numerį įrašo pati sistema. Ranka – tik jei sumokėta kitaip (pvz., grynaisiais):
            numerį perrašykite iš banko pavedimo (3–50 didžiųjų raidžių, skaitmenų, „-“ arba „/“).
          </p>
        </>
      )}
    </>
  );
}

/** Vienos eilutės forma: mokėjimo numeris + mygtukas. Kiekviena eilutė turi savo būseną, todėl klaida rodoma tik prie jos.
 *  Įprastai moka bankas (numerį įrašo sistema), todėl laukas suskleistas už mygtuko „Įrašyti Nr.“ – lentelė nebūna
 *  pilna vienodų laukų. Paspaudus atsiveria tas pats laukas kaip anksčiau (rankinis numeris, FR-9, lieka). */
function PayForm({ item }: { item: PaymentItem }) {
  const queryClient = useQueryClient();
  const [reference, setReference] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Atvėrus lauką mygtuku – žymeklis iškart jame (naudotojas pats paprašė, todėl fokuso perkėlimas laukiamas)
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const pay = useMutation({
    mutationFn: () =>
      ensureOk(
        api.POST('/api/v1/payments/{expenseId}', {
          params: { path: { expenseId: item.id } },
          // Numeris saugomas didžiosiomis raidėmis; versija – ta, kurią buhalteris matė (R17)
          body: { paymentReference: reference.trim().toUpperCase(), rowVersion: item.rowVersion },
        }),
      ),
    onSuccess: async () => {
      // Eilė, išlaidos peržiūra ir sąrašai pasenę – atsisiunčiami iš naujo; apmokėta išlaida dingsta iš šio sąrašo
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['expense', item.id] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);
    },
  });

  // Serverio klaida prie lauko (regex) arba bendra (pvz., 409)
  const fieldError = pay.error instanceof ApiError ? pay.error.fieldErrors['paymentReference']?.join(' ') : undefined;
  const generalError = pay.isError && !fieldError ? errorMessage(pay.error) : undefined;
  const conflict = pay.error instanceof ApiError && pay.error.status === 409;

  if (!open) {
    return (
      // Tylus veiksmas su pieštuku (ne balta dėžutė kiekvienoje eilutėje): įprastai moka bankas, ranka – retai
      <button type="button" className="btn btn-sm btn-quiet pay-open" aria-label={`Įrašyti mokėjimo Nr. ranka išlaidai #${item.id}`} onClick={() => setOpen(true)}>
        <Icon name="pen" />
        Įrašyti Nr.
      </button>
    );
  }

  return (
    <form
      className="pay-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        pay.mutate();
      }}
    >
      <input
        className="input upper"
        type="text"
        maxLength={50}
        autoComplete="off"
        autoCapitalize="characters" // iPhone: didžiosios raidės be Shift, be taisymo ir žodyno
        autoCorrect="off"
        spellCheck={false}
        aria-label={`Mokėjimo Nr. išlaidai #${item.id}`}
        aria-invalid={fieldError !== undefined}
        placeholder="Mokėjimo Nr."
        ref={input}
        value={reference}
        onChange={(e) => setReference(e.target.value)}
      />
      <button type="submit" className="btn btn-sm btn-ghost" disabled={pay.isPending}>
        Pažymėti apmokėta
      </button>
      {fieldError && (
        <p className="field-error" role="alert">
          {fieldError}
        </p>
      )}
      {generalError && (
        <p className="field-error" role="alert">
          {generalError}
          {conflict && (
            <>
              {' '}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => { pay.reset(); void queryClient.invalidateQueries({ queryKey: ['payments'] }); }}>
                Atnaujinti
              </button>
            </>
          )}
        </p>
      )}
    </form>
  );
}
