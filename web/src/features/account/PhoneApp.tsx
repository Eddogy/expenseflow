import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

const FILE = `${import.meta.env.BASE_URL}downloads/expenseflow.apk`;

/** Whether this company's server has the app. A development server answers any address with a page, so the type of the file is checked. */
async function hasApp(): Promise<boolean> {
  const response = await fetch(FILE, { method: 'HEAD' }).catch(() => null);
  return response?.ok === true && !(response.headers.get('Content-Type') ?? '').includes('text/html');
}

/** Where to get the phone app and what to answer when it asks for the company. Nothing is shown where there is no app. */
export function PhoneApp() {
  const { t } = useTranslation();
  const { data: available } = useQuery({ queryKey: ['phone-app'], queryFn: hasApp, staleTime: Infinity });
  if (!available) return null;
  return (
    <div className="phone-app">
      <h2>{t('ExpenseFlow in your phone')}</h2>
      <p>{t('Photograph a receipt right at the till: the phone reads the amount, the date and the vendor by itself.')}</p>
      <p>
        {t('When the app asks for the company address, enter')} <strong className="mono">{window.location.host}</strong>
      </p>
      <a className="button" href={FILE} download>
        {t('Download for Android')}
      </a>
    </div>
  );
}
