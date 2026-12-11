// Puslapiavimo skaičiavimai be React.

// „Rodyti po N eilučių“ pasirinkimai; sąrašo numatytasis dydis visada įtraukiamas.
const SIZE_CHOICES = [10, 25, 50, 100];

export function pageSizeOptions(defaultSize: number): number[] {
  return [...new Set([...SIZE_CHOICES, defaultSize])].sort((a, b) => a - b);
}

/** Dydis iš adreso (?size=25): tik iš pasirinkimų sąrašo, kitaip – numatytasis. */
export function readPageSize(raw: string | null, defaultSize: number): number {
  // Tik skaitmenys: Number('1e1') būtų 10
  const size = raw !== null && /^[1-9][0-9]{0,2}$/.test(raw) ? Number(raw) : 0;
  return pageSizeOptions(defaultSize).includes(size) ? size : defaultSize;
}

/**
 * Rodomi puslapių numeriai: pirmas, paskutinis ir einamasis su kaimynais, tarpai – „gap“ (1 … 9 10 11 … 20).
 * Vienas praleistas puslapis rodomas numeriu, ne „…“.
 */
export function pageItems(current: number, lastPage: number): (number | 'gap')[] {
  const wanted = new Set([1, lastPage, current - 1, current, current + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= lastPage).sort((a, b) => a - b);
  const items: (number | 'gap')[] = [];
  let previous = 0;
  for (const p of pages) {
    if (p - previous === 2) items.push(previous + 1);
    else if (p - previous > 2) items.push('gap');
    items.push(p);
    previous = p;
  }
  return items;
}

/**
 * Puslapio įrašų intervalas, pvz., 72 įrašai po 50, 2 puslapis → „51–72 iš 72“.
 * Puslapis apribojamas iki paskutinio, kad filtras nepaliktų tuščio puslapio.
 */
export function pageRange(page: number, pageSize: number, total: number) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), lastPage);
  return {
    current,
    lastPage,
    first: total === 0 ? 0 : (current - 1) * pageSize + 1,
    last: Math.min(current * pageSize, total),
  };
}
