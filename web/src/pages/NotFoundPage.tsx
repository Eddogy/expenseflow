import { Link } from 'react-router';
import { PageHeader } from '../components/PageHeader.tsx';

// Nežinomas adresas. Serveris SPA visada grąžina 200, todėl „nerastą“ nustato maršrutas „*“.
export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Puslapis nerastas" />
      <p>
        Puslapio rasti nepavyko. Gali būti, kad adresas įvestas netiksliai arba puslapio nebėra.
      </p>
      {/* Kodas padeda nurodyti problemą palaikymo tarnybai */}
      <p className="muted">Klaidos kodas: 404</p>
      <Link to="/" className="btn btn-primary">
        Grįžti į pradžią
      </Link>
    </>
  );
}
