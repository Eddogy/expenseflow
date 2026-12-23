import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIban, formatMoney, parseAmount } from '../../lib/format.ts';
import { hasValidIbanChecksum, IBAN } from '../../lib/patterns.ts';

// Next to the forms of a vendor, a project and an employee: the paper on which this data will appear.
// It fills in while typing, so a mistake is seen by comparing it with the real receipt or bank document.
// The drawing repeats the fields, so screen readers skip it; the sentence under it is for everyone.

function Preview({ children, hint }: { children: ReactNode; hint: string }) {
  return (
    <aside className="form-aside">
      <div aria-hidden="true">{children}</div>
      <p>{hint}</p>
    </aside>
  );
}

/** The top of a receipt from this vendor. */
export function VendorPreview({ name, city, companyCode, vatCode }: { name: string; city: string; companyCode: string; vatCode: string }) {
  const { t } = useTranslation();
  return (
    <Preview hint={t('Compare with a receipt or an invoice of this vendor: the name and both codes must be the same.')}>
      <div className="slip torn preview-slip">
        <p className="slip-shop">{name.trim() || t('Name')}</p>
        <p className="slip-center">{city.trim() || t('City')}</p>
        <p className="slip-center">
          {t('Company code')} {companyCode.trim() || '…'}
        </p>
        <p className="slip-center">
          {t('VAT no.')} {vatCode.trim().toUpperCase() || '…'}
        </p>
        <hr />
        <div className="preview-print" />
        <hr />
        <div className="slip-bars" />
      </div>
    </Preview>
  );
}

/** The order that pays this employee back. A stamp appears once the check digits of the IBAN are right. */
export function PayeePreview({ firstName, lastName, iban }: { firstName: string; lastName: string; iban: string }) {
  const { t } = useTranslation();
  const account = iban.replaceAll(' ', '').toUpperCase();
  return (
    <Preview hint={t('The company pays this person back to this account. Compare the number with the document of the bank.')}>
      <div className="slip torn preview-slip">
        <p className="slip-shop">{t('Payment order')}</p>
        <hr />
        <p>{t('Payee')}</p>
        <p>
          <b>{`${firstName} ${lastName}`.trim() || t('Name and surname')}</b>
        </p>
        <p className="preview-gap">IBAN</p>
        <p>
          <b>{account === '' ? 'LT…' : formatIban(account)}</b>
        </p>
        <hr />
        <div className="preview-print" />
        {IBAN.test(account) && hasValidIbanChecksum(account) && <p className="stamp">{t('IBAN is valid')}</p>}
      </div>
    </Preview>
  );
}

/** What a seller prints on an invoice: without these lines the VAT does not come back. */
export function BuyerPreview({ name, code, vatCode, address }: { name: string; code: string; vatCode: string; address: string }) {
  const { t } = useTranslation();
  return (
    <Preview hint={t('This is how the seller prints your company on an invoice. Employees see the same details in the expense form.')}>
      <div className="slip torn preview-slip">
        <p className="slip-shop">{t('VAT invoice')}</p>
        <hr />
        <p>{t('Buyer')}</p>
        <p>
          <b>{name.trim() || t('Name of the company')}</b>
        </p>
        <p>
          {t('Company code')} {code.trim() || '…'}
        </p>
        {vatCode.trim() !== '' && (
          <p>
            {t('VAT no.')} {vatCode.trim().toUpperCase()}
          </p>
        )}
        <p>{address.trim() || '…'}</p>
        <hr />
        <div className="preview-print" />
        <hr />
        <div className="slip-bars" />
      </div>
    </Preview>
  );
}

/** The folder in which the expenses of a project are collected. */
export function ProjectPreview({ code, name, client, budget, startDate, endDate }: { code: string; name: string; client: string; budget: string; startDate: string; endDate: string }) {
  const { t } = useTranslation();
  const amount = parseAmount(budget);
  return (
    <Preview hint={t('Employees choose the project by its code and name. When more is spent than the budget, the amount left turns red.')}>
      <div className="folder">
        <p className="folder-tab">{code.trim().toUpperCase() || 'PRJ-…'}</p>
        <div className="folder-body">
          <p className="folder-name">{name.trim() || t('Name')}</p>
          <p>{client.trim() || t('Client')}</p>
          <p className="folder-foot">
            <span>
              {startDate || '…'} – {endDate || '…'}
            </span>
            <b>{budget.trim() === '' ? t('No limit') : amount === null ? '… €' : formatMoney(amount)}</b>
          </p>
        </div>
      </div>
    </Preview>
  );
}
