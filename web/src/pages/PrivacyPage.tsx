import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader.tsx';

// The privacy notice: short, because GDPR asks for concise and clear information. It answers what GDPR article 13 requires:
// who is responsible, what is kept, why, who sees it, for how long, what a person can do and where to complain.
export function PrivacyPage() {
  const { t } = useTranslation();

  // Everything the website leaves in the browser. A server test checks that no cookie is missing from this list.
  const cookies = [
    { name: 'ExpenseFlow.SignIn', why: t('Remembers that you are signed in.'), until: t('Until you sign out or close the browser, at most 30 minutes without activity.') },
    { name: 'ExpenseFlow.Antiforgery, XSRF-TOKEN', why: t('Protect you: another website cannot send a request in your name.'), until: t('Until you close the browser.') },
    { name: 'ExpenseFlow.Company…', why: t('Only when you sign in with the company account: bring you back to where you began.'), until: t('Until you are back, at most an hour.') },
    { name: 'expenseflow-language, expenseflow-theme-choice', why: t('Remember the language and the light or dark look you chose.'), until: t('Until you clear the data of the browser.') },
    { name: 'ef-seen-…', why: t('Remembers that the opening animation has already been shown.'), until: t('Until you close the tab.') },
  ];

  return (
    <>
      <PageHeader title={t('Privacy notice')} subtitle={t('Updated 2026-12-24')} />

      <article className="sheet privacy">
        <h2>{t('Who is responsible')}</h2>
        <p>{t('Your employer: it decides what data is kept here and why. Send questions to your administrator.')}</p>

        <h2>{t('What data we keep')}</h2>
        <p>
          {t('Your name, work email, phone, position and department, the bank account (IBAN) for reimbursements, your expenses with their documents, and the country, dates and hours of your business trips. The change log keeps who changed what and when. We do not collect personal ID numbers, dates of birth or home addresses.')}
        </p>

        <h2>{t('Why we need it')}</h2>
        <p>
          {t('To approve, pay and record expenses. The legal grounds are your employment contract and the duty of the company to keep accounts. People make the decisions about expenses; the system only warns, for example about a possible duplicate.')}
        </p>

        <h2>{t('Who sees it')}</h2>
        <p>{t('You, your manager, accounting and the system administrator, each only what their work requires. To pay you back, your name and bank account are given to the bank. Nobody else gets the data.')}</p>
        <p>{t('If you sign in with the company account, that service learns that you came here, but it does not see your expenses. A seller is looked up in the public EU register by its VAT number alone.')}</p>

        <h2>{t('How long we keep it')}</h2>
        <p>{t('Paid expenses with their documents for 10 years, as accounting law requires. You can delete an expense yourself until it is approved.')}</p>

        <h2>{t('Your rights')}</h2>
        <p>
          {t('You can see and download everything we keep about you on the page')} <Link to="/my-data">{t('"My data"')}</Link>
          {t('. You can also ask your administrator to correct or delete wrong data, or object to how it is used.')}
        </p>
        <p>
          {t('If you think your data is not handled properly, you can complain to the')}{' '}
          <a href="https://vdai.lrv.lt" target="_blank" rel="noreferrer">{t('State Data Protection Inspectorate')}</a>.
        </p>

        <h2>{t('Cookies and what stays in your browser')}</h2>
        <p>{t('Only what is needed to sign in and to remember your own choices. There is no advertising and no visitor tracking, so there is nothing to ask your consent for.')}</p>
        <ul className="cookie-list">
          {cookies.map((c) => (
            <li key={c.name}>
              <code>{c.name}</code>
              <span>{c.why}</span>
              <small>{c.until}</small>
            </li>
          ))}
        </ul>
      </article>
    </>
  );
}
