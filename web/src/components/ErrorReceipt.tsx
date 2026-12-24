import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '../lib/format.ts';

// An error drawn as a till receipt: what was asked for, what was found and a stamp instead of "paid".
// The receipt is only a picture, so it is hidden from screen readers; the text next to it says everything.
export function ErrorReceipt({ code, lines, stamp, children }: { code: number; lines: readonly (readonly [label: string, amount: string])[]; stamp: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="error-view">
      <div className="error-text">{children}</div>
      <div className="slip torn error-slip" aria-hidden="true">
        <p className="slip-shop">ExpenseFlow</p>
        <p className="slip-center">{t('Error receipt no. {{code}}', { code })}</p>
        <hr />
        {lines.map(([label, amount]) => (
          <p className="slip-line" key={label}>
            <span>{label}</span>
            <span>{amount}</span>
          </p>
        ))}
        <hr />
        <p className="slip-line slip-total">
          <span>{t('TO PAY')}</span>
          <span>{formatAmount(0)}</span>
        </p>
        <hr />
        <p className="slip-center">{t('Thank you for your patience')}</p>
        <p className="stamp">{stamp}</p>
      </div>
    </div>
  );
}
