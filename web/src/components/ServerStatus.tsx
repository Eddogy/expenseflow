import { useEffect, useState } from 'react';
import { Notice } from './Feedback.tsx';

// ============================================================================
// ServerStatus.tsx – rodo, ar svetainė pasiekia serverį (API). Tai pirmas „tikras“ svetainės kreipimasis į serverį.
// Kodėl paprastas fetch, o ne TanStack Query: kol kas norime matyti, kas vyksta žingsnis po žingsnio; vėliau
// visus kreipimusis perims TanStack Query ir sugeneruoti API tipai.
// ============================================================================

// Trys galimos būsenos: kol laukiame atsakymo, serveris atsiliepė, serveris nepasiekiamas.
type State = 'checking' | 'ok' | 'down';

export function ServerStatus() {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    // AbortController leidžia nutraukti užklausą, jei naudotojas išeina iš puslapio, kol dar nesulaukta atsakymo.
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
