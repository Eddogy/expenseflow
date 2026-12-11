import { useEffect, useState } from 'react';
import { Notice } from './Feedback.tsx';

// Rodo, ar svetainė pasiekia serverį (API).

// Trys galimos būsenos: kol laukiame atsakymo, serveris atsiliepė, serveris nepasiekiamas.
type State = 'checking' | 'ok' | 'down';

export function ServerStatus() {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    // Išėjus iš puslapio užklausa nutraukiama
    const controller = new AbortController();
    // Adresas be https://localhost:7080: kreipiamės į tą patį adresą, iš kurio atsiųsta svetainė,
    // o Vite (vite.config.ts) užklausą persiunčia serveriui. Todėl naršyklei CORS tikrinimo nereikia.
    fetch('/api/v1/health', { signal: controller.signal })
      // response.ok yra true, kai būsenos kodas 200–299
      .then((response) => setState(response.ok ? 'ok' : 'down'))
      .catch((error: unknown) => {
        // AbortError – tai mes patys nutraukėme, būsenos keisti nereikia
        if (!(error instanceof DOMException && error.name === 'AbortError')) setState('down');
      });
    return () => controller.abort();
  }, []);

  if (state === 'checking') return <Notice kind="warning">Tikrinama, ar serveris veikia…</Notice>;
  if (state === 'ok') return <Notice kind="success">Serveris veikia</Notice>;
  return (
    <Notice kind="danger" title="Serveris nepasiekiamas">
      Patikrinkite, ar API paleistas (prievadas 7080).
    </Notice>
  );
}
