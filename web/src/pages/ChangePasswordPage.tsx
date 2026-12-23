import { useNavigate } from 'react-router';
import { api, ensureOk } from '../api/client.ts';
import { PageHeader } from '../components/PageHeader.tsx';
import { PasswordForm } from '../features/account/PasswordForm.tsx';
import { showToast } from '../lib/toast.ts';

export function ChangePasswordPage() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="Slaptažodžio keitimas" subtitle="Kituose įrenginiuose reikės prisijungti iš naujo." />
      <section className="form-page narrow">
        <PasswordForm
          askCurrent
          submitLabel="Pakeisti slaptažodį"
          save={({ currentPassword, newPassword }) => ensureOk(api.POST('/api/v1/auth/change-password', { body: { currentPassword, newPassword } }))}
          onSaved={() => {
            showToast('Slaptažodis pakeistas.', 'success');
            void navigate('/my-data');
          }}
        />
      </section>
    </>
  );
}
