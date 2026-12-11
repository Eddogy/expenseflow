import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

/**
 * Puslapio piešimas testui be tinklo ir be tikros naršyklės: adresų „atmintyje“ (MemoryRouter) ir TanStack Query
 * talpykla be pakartojimų (retry: false) – nepavykusi užklausa iškart rodo klaidą, o ne laukia kelių bandymų.
 * path – maršruto šablonas (pvz., „/vendors/:id/edit“), url – tikras adresas, kuriuo „atėjo“ naudotojas.
 */
export function renderPage(ui: ReactElement, { path = '/', url = path }: { path?: string; url?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={ui} />
          {/* Kiti adresai (pvz., po sėkmingo išsaugojimo) – tuščias puslapis, kad nekiltų „No routes matched“ įspėjimų */}
          <Route path="*" element={<p>Kitas puslapis</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
