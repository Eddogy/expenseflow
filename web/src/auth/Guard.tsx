import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { useAuth } from './useAuth.ts';

// Sends a visitor to /login, and an account without a role to /pending. This is only a convenience: the real protection is on the server.
export function Guard({ children }: { children: ReactNode }) {
  const { user, isLoading, error, retry } = useAuth();
  const location = useLocation();

  if (isLoading) return <Loading />;
  // The server cannot be reached: show the reason and let the user try again
  if (error) {
    return (
      <div className="state-page">
        <ErrorNotice error={error} onRetry={retry} />
      </div>
    );
  }
  // Remember where the user wanted to go, to return there after signing in
  if (user === null) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.isPending) return <Navigate to="/pending" replace />;
  return children;
}
