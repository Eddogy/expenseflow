import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { useAuth } from './useAuth.ts';

// Neprisijungusį nukreipia į /login, paskyrą be vaidmens – į /pending. Tai tik patogumas: tikrąją apsaugą daro serveris.
export function Guard({ children }: { children: ReactNode }) {
  const { user, isLoading, error, retry } = useAuth();
  const location = useLocation();

  if (isLoading) return <Loading />;
  // Serveris nepasiekiamas – rodome priežastį ir leidžiame bandyti iš naujo
  if (error) {
    return (
      <div className="state-page">
        <ErrorNotice error={error} onRetry={retry} />
      </div>
    );
  }
  // Įsimename, kur norėta patekti, kad po prisijungimo grįžtume ten
  if (user === null) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.isPending) return <Navigate to="/pending" replace />;
  return children;
}
