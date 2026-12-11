import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router';
import { ME_KEY, useAuth } from '../auth/useAuth.ts';
import { Notice } from '../components/Feedback.tsx';
import { PageHeader } from '../components/PageHeader.tsx';

// P20: paskyra be vaidmens laukia, kol administratorius ją susies su darbuotoju (R20).
export function PendingPage() {
  const { user, isLoading, logout } = useAuth();
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return null;
  if (user === null) return <Navigate to="/login" replace />;
  if (!user.isPending) return <Navigate to="/" replace />;

  const recheck = async () => {
    await client.invalidateQueries({ queryKey: ME_KEY });
    setMessage('Paskyra dar neaktyvuota.'); // jei būtų aktyvuota, Navigate aukščiau jau būtų nuvedęs į pradžią
  };

  return (
    // AuthLayout jau turi kortelę, todėl papildomo rėmelio nereikia
    <>
      <PageHeader title="Laukiama patvirtinimo" />
      <div className="stack">
        <p>
          Paskyra <strong>{user.email}</strong> sukurta. Administratorius ją netrukus susies su darbuotojo įrašu ir
          priskirs vaidmenį – tada galėsite naudotis sistema.
        </p>
        {message && <Notice kind="warning">{message}</Notice>}
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void recheck()}>
            Patikrinti dar kartą
          </button>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Atsijungti
          </button>
        </div>
      </div>
    </>
  );
}
