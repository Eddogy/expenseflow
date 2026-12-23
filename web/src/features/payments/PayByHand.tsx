import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { showToast } from '../../lib/toast.ts';
import type { Payable } from './useBankPayment.ts';

/** The money was given another way, for example in cash: the number of that payment is typed in. Folded, because usually the bank pays. */
export function PayByHand({ expense }: { expense: Payable }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [reference, setReference] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const refresh = () => Promise.all(['payments', 'expense', 'expenses'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  const pay = useMutation({
    mutationFn: () =>
      ensureOk(
        api.POST('/api/v1/payments/{expenseId}', {
          params: { path: { expenseId: expense.id } },
          // The version is the one the accountant saw
          body: { paymentReference: reference.trim().toUpperCase(), rowVersion: expense.rowVersion },
        }),
      ),
    onSuccess: async () => {
      showToast(t('Expense #{{id}} is marked as paid.', { id: expense.id }), 'success');
      await refresh();
    },
  });

  if (!open) {
    return (
      <button type="button" className="button button-quiet button-small pay-open" onClick={() => setOpen(true)}>
        {t('Paid another way? Enter the number')}
      </button>
    );
  }

  const fieldError = pay.error instanceof ApiError ? pay.error.fieldErrors['paymentReference']?.join(' ') : undefined;
  const error = pay.isError ? (fieldError ?? errorMessage(pay.error)) : undefined;
  const conflict = pay.error instanceof ApiError && pay.error.status === 409; // somebody was faster: the data must be loaded again
  return (
    <form
      className="pay-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        pay.mutate();
      }}
    >
      <label className="field-label" htmlFor="pay-number">
        {t('Payment no. for expense #{{id}}', { id: expense.id })}
      </label>
      <input
        id="pay-number"
        className="input upper mono"
        type="text"
        maxLength={50}
        autoComplete="off"
        autoCapitalize="characters" // iPhone: capital letters without Shift, no autocorrect and no dictionary
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={error !== undefined}
        aria-describedby="pay-number-hint"
        ref={input}
        value={reference}
        onChange={(e) => setReference(e.target.value)}
      />
      <button type="submit" className="button button-second" disabled={pay.isPending}>
        {t('Mark as paid')}
      </button>
      <p id="pay-number-hint" className={error === undefined ? 'field-hint' : 'field-error'} role={error === undefined ? undefined : 'alert'}>
        {error ?? t('3–50 letters, digits, "-" or "/", for example the number of a cash voucher.')}
        {conflict && (
          <>
            {' '}
            <button type="button" className="button button-small button-second" onClick={() => { pay.reset(); void refresh(); }}>
              {t('Refresh')}
            </button>
          </>
        )}
      </p>
    </form>
  );
}
