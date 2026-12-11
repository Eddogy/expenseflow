import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { BatchPaymentResult, PaymentItem } from '../../api/types.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { showToast } from '../../lib/toast.ts';
import { formatMoney, plural } from '../../lib/format.ts';
import { totalCents } from './filterPayments.ts';

// Apmokėjimas per banką: pažymėtos išlaidos siunčiamos į banką, mokėjimo Nr. įrašomi automatiškai.
// Bankas imituotas – svetainė kalba tik su mūsų serveriu.

/** Žymėjimo juosta apačioje su patvirtinimu (pinigų siuntimas negrįžtamas). */
export function BankPayBar({ selected, onClear, onDone }: { selected: readonly PaymentItem[]; onClear: () => void; onDone: () => void }) {
  const queryClient = useQueryClient();
  const total = formatMoney(totalCents(selected) / 100);

  const pay = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/payments/batch', {
          // Versija, kurią matė buhalteris (R17)
          body: { items: selected.map((p) => ({ expenseId: p.id, rowVersion: p.rowVersion })) },
        }),
      ),
    onSuccess: async (result) => {
      const failed = result.lines.filter((l) => !l.paid);
      showToast(resultText(result), failed.length > 0 ? 'danger' : 'success');
      onDone();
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
        // Linksnis pagal skaičių: 1 pavedimą, 2 pavedimus, 10 pavedimų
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

/** Vienos išlaidos apmokėjimas jos puslapyje – tas pats serverio veiksmas ir taisyklės (R7, R11, R17). */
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
