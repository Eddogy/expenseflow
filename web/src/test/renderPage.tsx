import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';

/**
 * Puslapis testui: MemoryRouter ir Query be pakartojimų (klaida rodoma iškart).
 * path – maršruto šablonas, url – adresas, kuriuo atėjo naudotojas.
 */
export function renderPage(ui: ReactElement, { path = '/', url = path }: { path?: string; url?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={<p>Kitas puslapis</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
