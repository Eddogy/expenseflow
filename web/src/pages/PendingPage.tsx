import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ME_KEY, useAuth } from '../auth/useAuth.ts';
import { Email } from '../components/Email.tsx';
import { Notice } from '../components/Feedback.tsx';
import { PageHeader } from '../components/PageHeader.tsx';

// An account without a role waits until the administrator links it with an employee.
export function PendingPage() {
  const { t } = useTranslation();
  const { user, isLoading, logout } = useAuth();
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return null;
  if (user === null) return <Navigate to="/login" replace />;
  if (!user.isPending) return <Navigate to="/" replace />;

  const recheck = async () => {
    await client.invalidateQueries({ queryKey: ME_KEY });
    setMessage(t('The account is not active yet.')); // if it were active, Navigate above would have led home already
  };

  return (
    // AuthLayout already has a card, so no extra frame is needed
    <>
      <PageHeader title={t('Waiting for approval')} />
      <div className="stack">
        <p>
          {t('Account')} <strong><Email address={user.email} /></strong> {t('has been created. An administrator will link it to your employee record and give you a role. After that you can start.')}
        </p>
        {message && <Notice kind="warning">{message}</Notice>}
        <div className="form-actions">
          <button type="button" className="button button-main" onClick={() => void recheck()}>
            {t('Check again')}
          </button>
          <button type="button" className="button button-second" onClick={logout}>
            {t('Sign out')}
          </button>
        </div>
      </div>
    </>
  );
}
