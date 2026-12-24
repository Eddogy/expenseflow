import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { Notice } from '../../components/Feedback.tsx';
import { PasswordForm } from '../../features/account/PasswordForm.tsx';
import { readResetLink } from '../../features/account/resetLink.ts';

/** Opened from an invitation: the first thing a new person sees. */
export function WelcomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [link] = useState(() => readResetLink(window.location.hash));

  return (
    <>
      <title>{`${t('Welcome')} – ExpenseFlow`}</title>
      <h1>{t('Welcome')}</h1>
      {link === null ? (
        <Notice kind="danger" title={t('The link is incomplete')}>
          {t('Copy the whole link or ask your administrator for a new one.')}
        </Notice>
      ) : (
        <>
          <p className="auth-intro">{t('Here you give in receipts and get your money back. Create a password, and that is all.')}</p>
          <PasswordForm
            askCurrent={false}
            submitLabel={t('Create the password')}
            save={(values) => ensureOk(api.POST('/api/v1/auth/reset-password', { body: { ...link, newPassword: values.newPassword } }))}
            // replace: "Back" must not return to the used link
            onSaved={() => void navigate('/login', { replace: true, state: { flash: t('The password is saved. Sign in with your work email.') } })}
          />
        </>
      )}
      <p className="auth-links">
        <Link to="/login">{t('I already have a password')}</Link>
      </p>
    </>
  );
}
