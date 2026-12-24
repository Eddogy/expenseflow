import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { Notice } from '../../components/Feedback.tsx';
import { PasswordForm } from '../../features/account/PasswordForm.tsx';
import { readResetLink } from '../../features/account/resetLink.ts';

/** Opened from the one-time link an administrator handed over. */
export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [link] = useState(() => readResetLink(window.location.hash));

  if (link === null) {
    return (
      <>
        <h1>{t('New password')}</h1>
        <Notice kind="danger" title={t('The link is incomplete')}>
          {t('Copy the whole link or ask your administrator for a new one.')}
        </Notice>
        <p className="auth-links">
          <Link to="/login">{t('Back to sign in')}</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>{t('New password')}</h1>
      <p className="auth-intro">{t('The link works once. After changing the password, sign in again.')}</p>
      <PasswordForm
        askCurrent={false}
        submitLabel={t('Save the password')}
        save={(values) => ensureOk(api.POST('/api/v1/auth/reset-password', { body: { ...link, newPassword: values.newPassword } }))}
        // replace: "Back" must not return to the used link
        onSaved={() => void navigate('/login', { replace: true, state: { flash: t('Password changed. Sign in.') } })}
      />
    </>
  );
}
