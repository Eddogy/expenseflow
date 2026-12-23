import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '../lib/format.ts';

// An error drawn as a till receipt: what was asked for, what was found and a stamp instead of "paid".
// The receipt is only a picture, so it is hidden from screen readers; the text next to it says everything.
export function ErrorReceipt({ code, lines, stamp, children }: { code: number; lines: readonly (readonly [label: string, amount: string])[]; stamp: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="error-receipt">
      <div className="error-receipt-text">{children}</div>
      <div className="paper" aria-hidden="true">
        <p className="rc rb">ExpenseFlow</p>
        <p className="rc">{t('Error receipt no. {{code}}', { code })}</p>
        <hr />
        {lines.map(([label, amount]) => (
          <p className="row" key={label}>
            <span>{label}</span>
            <span>{amount}</span>
          </p>
        ))}
        <hr />
        <p className="row tot">
          <span>{t('TO PAY')}</span>
          <span>{formatAmount(0)}</span>
        </p>
        <hr />
        <p className="rc">{t('Thank you for your patience')}</p>
        <p className="paper-stamp">{stamp}</p>
      </div>
    </div>
  );
}
