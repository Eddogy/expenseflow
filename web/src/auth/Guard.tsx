import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { Logo } from '../components/Logo.tsx';
import { useAuth } from './useAuth.ts';

// Sends a visitor to /login, and an account without a role to /pending. This is only a convenience: the real protection is on the server.
export function Guard({ children }: { children: ReactNode }) {
  const { user, isLoading, error, retry } = useAuth();
  const location = useLocation();

  if (isLoading) return <Start><Loading /></Start>;
  // The server cannot be reached: show the reason and let the user try again
  if (error) return <Start><ErrorNotice error={error} onRetry={retry} /></Start>;
  // Remember where the user wanted to go, to return there after signing in
  if (user === null) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.isPending) return <Navigate to="/pending" replace />;
  return children;
}

// Before we know who came: the same black bar without the menu, so the page does not jump when the menu appears
function Start({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="start-bar night">
        <Logo />
      </div>
      <main className="app-main">{children}</main>
    </>
  );
}
