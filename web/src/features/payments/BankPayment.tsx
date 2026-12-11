import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { BatchPaymentResult, PaymentItem } from '../../api/types.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { showToast } from '../../lib/toast.ts';
import { formatMoney, plural } from '../../lib/format.ts';
import { totalCents } from './filterPayments.ts';

// ============================================================================
// BankPayment.tsx – „Apmokėti per banką“: buhalteris pažymi išlaidas varnelėmis, o sistema pati nusiunčia pavedimus į
// banką (POST /api/v1/payments/batch) ir įrašo banko grąžintus mokėjimo numerius. Taip numerio nebereikia perrašinėti
// ranka. Bankas dabar imituotas (bandomasis), bet svetainė to nežino – ji kalba tik su mūsų serveriu.
// ============================================================================

/** Žymėjimo juosta apačioje (SelectionBar): kiek pažymėta, už kiek, ir mygtukas su patvirtinimo langu (pinigų siuntimas –
 *  negrįžtamas). Rezultatas – pranešimu apačioje (Toast): kiek priėmė bankas (su numeriais) ir kurių nepraleido (kodėl). */
export function BankPayBar({ selected, onClear, onDone }: { selected: readonly PaymentItem[]; onClear: () => void; onDone: () => void }) {
  const queryClient = useQueryClient();
  const total = formatMoney(totalCents(selected) / 100);

  const pay = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/payments/batch', {
          // Kiekvienai išlaidai – versija, kurią buhalteris matė: jei kas nors ją ką tik pakeitė, serveris tą išlaidą praleis (R17)
          body: { items: selected.map((p) => ({ expenseId: p.id, rowVersion: p.rowVersion })) },
        }),
      ),
    onSuccess: async (result) => {
      const failed = result.lines.filter((l) => !l.paid);
      showToast(resultText(result), failed.length > 0 ? 'danger' : 'success');
      onDone();
      // Apmokėtos dingsta iš sąrašo; pasikeičia ir varpelio skaičius bei išlaidų būsenos kituose puslapiuose
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['expense'] }),
      ]);
    },
    onError: (error) => showToast(`Į banką išsiųsti nepavyko: ${errorMessage(error)}`, 'danger'),
  });

  return (
    <SelectionBar count={selected.length} summary={`Pažymėta: ${selected.length}, suma ${total}`} onClear={onClear}>
      <ConfirmButton
        label={pay.isPending ? 'Siunčiama…' : 'Apmokėti per banką'}
        className="btn btn-primary btn-sm"
        confirmClassName="btn btn-primary"
        confirmLabel="Siųsti į banką"
        disabled={pay.isPending}
        // plural – linksnis pagal skaičių (1 ir 21 pavedimą, 2–9 pavedimus, 10–20 pavedimų); „11 pavedimus“ būtų klaida
        question={`Siųsti į banką ${plural(selected.length, ['pavedimą', 'pavedimus', 'pavedimų'])} už ${total}? Bankas grąžins mokėjimo numerius, o išlaidos bus pažymėtos apmokėtomis.`}
        onConfirm={() => pay.mutate()}
      />
    </SelectionBar>
  );
}

/** Vienas trumpas sakinys pranešimui: kiek priėmė (iki 3 – su numeriais) ir kurių bankas ar taisyklės nepraleido. */
function resultText(result: BatchPaymentResult): string {
  const paid = result.lines.filter((l) => l.paid);
  const failed = result.lines.filter((l) => !l.paid);
  const parts: string[] = [];
  if (paid.length > 0) {
    const numbers = paid.length <= 3 ? ` (${paid.map((l) => `#${l.expenseId} – ${l.paymentReference ?? ''}`).join(', ')})` : '';
    parts.push(`Bankas priėmė ${plural(result.paidCount, ['pavedimą', 'pavedimus', 'pavedimų'])} už ${formatMoney(result.paidAmount)}${numbers}.`);
  }
  if (failed.length > 0) parts.push(`Neapmokėta: ${failed.map((l) => `#${l.expenseId} – ${l.error ?? ''}`).join('; ')}.`);
  return parts.join(' ');
}

/** Vienos išlaidos apmokėjimas tiesiai jos puslapyje (buhalteriui nereikia jos ieškoti „Apmokėjimuose“).
 *  Tas pats serverio veiksmas kaip sąraše (POST /api/v1/payments/batch su viena išlaida), todėl tikrinamos tos pačios
 *  taisyklės: R7 (tik patvirtinta), R11 (ne savo ir ne paties patvirtinta), R17 (versija, kurią žmogus matė). */
export function PayNowButton({ expenseId, rowVersion, amount, employeeName }: { expenseId: number; rowVersion: string; amount: number; employeeName: string }) {
  const queryClient = useQueryClient();
  const pay = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/payments/batch', { body: { items: [{ expenseId, rowVersion }] } })),
    onSuccess: async (result) => {
      showToast(resultText(result), result.failedCount > 0 ? 'danger' : 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expense', expenseId] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);
    },
    onError: (error) => showToast(`Į banką išsiųsti nepavyko: ${errorMessage(error)}`, 'danger'),
  });
  return (
    <ConfirmButton
      label={pay.isPending ? 'Siunčiama…' : 'Apmokėti per banką'}
      className={pay.isPending ? 'btn btn-primary is-busy' : 'btn btn-primary'}
      confirmClassName="btn btn-primary"
      confirmLabel="Siųsti į banką"
      disabled={pay.isPending}
      question={`Siųsti į banką pavedimą už ${formatMoney(amount)}? Išlaida #${expenseId}, gavėjas – ${employeeName}. Bankas grąžins mokėjimo numerį, o išlaida bus pažymėta apmokėta.`}
      onConfirm={() => pay.mutate()}
    />
  );
}
