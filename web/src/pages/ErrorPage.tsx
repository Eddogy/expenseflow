import { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Logo } from '../components/Logo.tsx';

// Klaidos tekstas programuotojui: maršruto klaida, programos klaida su „stack“ arba kita reikšmė.
function describeError(error: unknown): string {
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`;
  if (error instanceof Error) return error.stack ?? `${error.name}: ${error.message}`;
  return String(error);
}

// Netikėtos klaidos puslapis. Be Layout, nes klaida galėjo kilti būtent jame.
export function ErrorPage() {
  const error = useRouteError();

  // Rašome efekte, o ne piešiant: StrictMode piešia du kartus ir žurnalas dubliuotųsi.
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="app-main error-page">
      <title>Klaida – ExpenseFlow</title>
      <Logo />
      <h1>Įvyko netikėta klaida</h1>
      <p>
        Veiksmo atlikti nepavyko. Pabandykite perkrauti puslapį. Jei klaida kartojasi, kreipkitės į sistemos administratorių
        ir nurodykite, ką darėte.
      </p>
      <p className="row">
        {/* Tikras perkrovimas, o ne maršrutizatorius: išvalo galimai sugadintą programos būseną */}
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Perkrauti puslapį
        </button>
        <a className="btn btn-ghost" href="/">
          Grįžti į pradžią
        </a>
      </p>

      {/* Techninė informacija – tik kūrimo režime: naudotojui ji atskleistų vidinę sistemos sandarą */}
      {import.meta.env.DEV && (
        <details className="error-details">
          <summary>Techninė informacija (rodoma tik kūrimo režime)</summary>
          <pre>{describeError(error)}</pre>
        </details>
      )}
    </main>
  );
}
