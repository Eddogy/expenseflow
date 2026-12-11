import { useSearchParams } from 'react-router';
import { pageRange, readPageSize } from './pagination.ts';
import { fold } from './text.ts';

// Katalogų sąrašų paieška, filtras ir puslapis adrese, kad išliktų perkrovus ir grįžus „Atgal“.
export type Show = 'all' | 'active' | 'inactive';
export const DEFAULT_PAGE_SIZE = 15;

export function useCatalogList<T extends { isActive: boolean }>(items: readonly T[], matches: (item: T, text: string) => boolean) {
  const [params, setParams] = useSearchParams();
  const search = (params.get('q') ?? '').slice(0, 100);
  const showParam = params.get('show');
  const show: Show = showParam === 'active' || showParam === 'inactive' ? showParam : 'all';
  const pageParam = params.get('page') ?? '';
  const page = /^[1-9][0-9]{0,3}$/.test(pageParam) ? Number(pageParam) : 1;
  const pageSize = readPageSize(params.get('size'), DEFAULT_PAGE_SIZE);

  // matches lygina su fold(laukas)
  const text = fold(search.trim());
  const filtered = items.filter((item) => (show === 'all' || item.isActive === (show === 'active')) && (text === '' || matches(item, text)));

  const { current, first, last } = pageRange(page, pageSize, filtered.length);
  const visible = filtered.slice(first === 0 ? 0 : first - 1, last);

  // Į adresą rašomos tik ne numatytosios reikšmės
  const write = (next: { q: string; show: Show; page: number; size: number }) => {
    const out = new URLSearchParams();
    if (next.q.trim() !== '') out.set('q', next.q);
    if (next.show !== 'all') out.set('show', next.show);
    if (next.page > 1) out.set('page', String(next.page));
    if (next.size !== DEFAULT_PAGE_SIZE) out.set('size', String(next.size));
    setParams(out, { replace: true }); // replace – „Atgal“ neperjungia kiekvieno filtro atskirai
  };

  return {
    search,
    show,
    page: current,
    pageSize,
    total: filtered.length,
    all: items.length,
    visible,
    setSearch: (q: string) => write({ q, show, page: 1, size: pageSize }),
    setShow: (s: Show) => write({ q: search, show: s, page: 1, size: pageSize }),
    setPage: (p: number) => write({ q: search, show, page: p, size: pageSize }),
    setPageSize: (size: number) => write({ q: search, show, page: 1, size }),
  };
}
