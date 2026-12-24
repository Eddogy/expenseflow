import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFeedback } from './Feedback';

/** One careless swipe from the edge of the phone must not throw away a filled-in form. */
export function useAskBeforeLeaving(changed: boolean): void {
  const { t } = useTranslation();
  const { confirm } = useFeedback();
  const [sure, setSure] = useState(false);

  usePreventRemove(changed && !sure, ({ repeat }) => {
    void confirm({ title: t('Leave this form?'), text: t('What you filled in will not be saved.'), confirmLabel: t('Leave'), danger: true }).then((yes) => {
      if (!yes) return;
      setSure(true);
      repeat();
    });
  });
}
