import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../api/client.ts';
import { PageHeader } from '../components/PageHeader.tsx';
import { PasswordForm } from '../features/account/PasswordForm.tsx';
import { showToast } from '../lib/toast.ts';

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title={t('Password change')} subtitle={t('You will need to sign in again on your other devices.')} />
      <section className="form-page narrow">
        <PasswordForm
          askCurrent
          submitLabel={t('Change the password')}
          save={({ currentPassword, newPassword }) => ensureOk(api.POST('/api/v1/auth/change-password', { body: { currentPassword, newPassword } }))}
          onSaved={() => {
            showToast(t('Password changed.'), 'success');
            void navigate('/my-data');
          }}
        />
      </section>
    </>
  );
}
