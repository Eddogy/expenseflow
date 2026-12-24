import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { waitingTimesQuery } from '../../api/queries.ts';

/** One sentence from the expenses paid lately: when the money comes, or on whose desk it waits. Says nothing until there are enough of them. */
export function UsualWait({ of }: { of: 'own' | 'manager' | 'accountant' }) {
  const { t } = useTranslation();
  const times = useQuery(waitingTimesQuery()).data;
  if (!times) return null;
  const words = (days: number) => (days === 0 ? t('less than a day') : t('{{count}} days', { count: days }));
  const { moneyBackDays, decisionDays, paymentDays, myDecisionDays } = times;

  const sentence =
    of === 'own'
      ? moneyBackDays !== null && t('From submitting to the money: usually {{days}}.', { days: words(moneyBackDays) })
      : of === 'manager'
        ? myDecisionDays !== null && t('From submitting to your decision: usually {{days}}.', { days: words(myDecisionDays) })
        : decisionDays !== null &&
          paymentDays !== null &&
          t("From submitting to the manager's decision: usually {{decision}}, and from there to the money {{payment}}.", { decision: words(decisionDays), payment: words(paymentDays) });
  return sentence ? <p className="home-usual">{sentence}</p> : null;
}
