import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CompanyCard, DocumentType, ExpenseCategory } from '../../api/types.ts';
import { formatMoney } from '../../lib/format.ts';
import { cashReceiptLimit, invoiceRecommended, vatReturn } from '../../lib/vat.ts';

interface VatAnswerProps {
  amount: number;
  vatAmount: number;
  documentType: DocumentType;
  category: ExpenseCategory | '';
  buyerNamed: boolean;
  vendorVatCode: string;
  company: CompanyCard;
}

/**
 * Whether the company gets the VAT back, said while the person can still ask the seller for another document.
 * It never stops the person: the expense can be submitted either way.
 */
export function VatAnswer({ amount, vatAmount, documentType, category, buyerNamed, vendorVatCode, company }: VatAnswerProps) {
  const { t } = useTranslation();
  if (category === '') return null;
  const { back, lost, reason } = vatReturn({ vatAmount, amount, documentType, category, buyerNamed, vendorVatCode });
  const tooLarge = invoiceRecommended(documentType, category, amount);
  if (vatAmount === 0 && !tooLarge) return null;

  if (!tooLarge && lost === 0) {
    return (
      <p className="vat-answer" role="status">
        {reason === 'AnotherCountry'
          ? t('VAT paid in another country is not reclaimed in Lithuania.')
          : reason === 'ClientEntertainment'
            ? t('The company gets back {{amount}} of VAT: half of it, as for all client entertainment.', { amount: formatMoney(back) })
            : t('The company gets back {{amount}} of VAT.', { amount: formatMoney(back) })}
      </p>
    );
  }

  return (
    <div className="vat-answer vat-ask">
      <div role="status">
        {lost > 0 && <p className="vat-ask-title">{t('{{amount}} of VAT will not come back', { amount: formatMoney(lost) })}</p>}
        <p>
          {tooLarge
            ? t('A till receipt over {{limit}} is not enough for accounting. Ask the seller for an invoice.', { limit: formatMoney(cashReceiptLimit(category)) })
            : reason === 'BuyerNotNamed'
              ? t('Next time show the company card at the till: the receipt must name the company. Or ask for a VAT invoice.')
              : t('It comes back only with a VAT invoice. The seller needs these details to write it.')}
        </p>
      </div>
      <CompanyDetails company={company} />
    </div>
  );
}

/** What the seller asks for. One press copies it all, for example into a message to the seller. */
function CompanyDetails({ company }: { company: CompanyCard }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const lines = [company.name, `${t('Company code')} ${company.code}`, `${t('VAT no.')} ${company.vatCode}`, company.address];

  async function copy() {
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="company-card">
      <p>
        {lines.map((line, i) => (
          <span key={line} className={i === 0 ? 'company-card-name' : undefined}>
            {line}
          </span>
        ))}
      </p>
      <button type="button" className="link-button" onClick={() => void copy().catch(() => undefined)}>
        {copied ? t('Copied') : t('Copy')}
      </button>
    </div>
  );
}
