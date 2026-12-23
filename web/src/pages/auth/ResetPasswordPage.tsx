import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { Notice } from '../../components/Feedback.tsx';
import { PasswordForm } from '../../features/account/PasswordForm.tsx';
import { readResetLink } from '../../features/account/resetLink.ts';

/** Opened from the one-time link an administrator handed over. */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [link] = useState(() => readResetLink(window.location.hash));

  if (link === null) {
    return (
      <>
        <h1>Naujas slaptažodis</h1>
        <Notice kind="danger" title="Nuoroda nepilna">
          Nukopijuokite visą nuorodą arba paprašykite administratoriaus naujos.
        </Notice>
        <p className="auth-links">
          <Link to="/login">Grįžti į prisijungimą</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>Naujas slaptažodis</h1>
      <p className="auth-intro">Nuoroda galioja vieną kartą. Pakeitę slaptažodį prisijungsite iš naujo.</p>
      <PasswordForm
        askCurrent={false}
        submitLabel="Išsaugoti slaptažodį"
        save={(values) => ensureOk(api.POST('/api/v1/auth/reset-password', { body: { ...link, newPassword: values.newPassword } }))}
        // replace: "Back" must not return to the used link
        onSaved={() => void navigate('/login', { replace: true, state: { flash: 'Slaptažodis pakeistas. Prisijunkite.' } })}
      />
    </>
  );
}
