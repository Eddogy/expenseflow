import { useTranslation } from 'react-i18next';
import { Share, Text, View } from 'react-native';

import type { CompanyCard, DocumentType, ExpenseCategory } from '@/api/types';
import { formatMoney } from '@/lib/format';
import { cashReceiptLimit, invoiceRecommended, vatReturn } from '@/lib/vat';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { Dash } from './Paper';

interface VatAnswerProps {
  amount: number;
  vatAmount: number;
  documentType: DocumentType;
  category: ExpenseCategory;
  buyerNamed: boolean;
  vendorVatCode: string;
  company: CompanyCard;
}

/**
 * Whether the company gets the VAT back, said while the person is still at the till and can ask for another document.
 * It never stops the person: the expense can be submitted either way.
 */
export function VatAnswer({ amount, vatAmount, documentType, category, buyerNamed, vendorVatCode, company }: VatAnswerProps) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { back, lost, reason } = vatReturn({ vatAmount, amount, documentType, category, buyerNamed, vendorVatCode });
  const tooLarge = invoiceRecommended(documentType, category, amount);
  if (vatAmount === 0 && !tooLarge) return null;

  if (!tooLarge && lost === 0) {
    return (
      <Text style={type.meta} accessibilityLiveRegion="polite">
        {reason === 'AnotherCountry'
          ? t('VAT paid in another country is not reclaimed in Lithuania.')
          : reason === 'ClientEntertainment'
            ? t('The company gets back {{amount}} of VAT: half of it, as for all client entertainment.', { amount: formatMoney(back) })
            : t('The company gets back {{amount}} of VAT.', { amount: formatMoney(back) })}
      </Text>
    );
  }

  // What the seller asks for. The phone offers the ways to send it: a message, an email, a copy
  const details = [company.name, `${t('Company code')} ${company.code}`, `${t('VAT no.')} ${company.vatCode}`, company.address];
  return (
    <View style={styles.ask}>
      <Dash color={colors.borderStrong} />
      <View style={styles.words} accessibilityLiveRegion="polite">
        {lost > 0 && <Text style={styles.title}>{t('{{amount}} of VAT will not come back', { amount: formatMoney(lost) })}</Text>}
        <Text style={type.body}>
          {tooLarge
            ? t('A till receipt over {{limit}} is not enough for accounting. Ask the seller for an invoice.', { limit: formatMoney(cashReceiptLimit(category)) })
            : reason === 'BuyerNotNamed'
              ? t('Next time show the company card at the till: the receipt must name the company. Or ask for a VAT invoice.')
              : t('It comes back only with a VAT invoice. The seller needs these details to write it.')}
        </Text>
      </View>
      <View>
        {details.map((line, i) => (
          <Text key={line} style={[type.meta, i === 0 && styles.company]} selectable>
            {line}
          </Text>
        ))}
      </View>
      <View style={styles.send}>
        <Button title={t('Send the details to the seller')} variant="second" small onPress={() => void Share.share({ message: details.join('\n') }).catch(() => undefined)} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  ask: { gap: 14 },
  words: { gap: 3 },
  title: { fontSize: 16, fontWeight: '600', lineHeight: 23, color: t.colors.warning },
  company: { fontSize: 15, fontWeight: '600', lineHeight: 22, color: t.colors.textStrong },
  send: { flexDirection: 'row' },
}));
