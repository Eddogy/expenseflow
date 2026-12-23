// Paging calculations without React.

// The choices of "Show N rows"; the default size of a list is always one of them.
const SIZE_CHOICES = [10, 25, 50, 100];

export function pageSizeOptions(defaultSize: number): number[] {
  return [...new Set([...SIZE_CHOICES, defaultSize])].sort((a, b) => a - b);
}

/** The size from the address (?size=25): only one of the choices, otherwise the default. */
export function readPageSize(raw: string | null, defaultSize: number): number {
  // Digits only: Number('1e1') would be 10
  const size = raw !== null && /^[1-9][0-9]{0,2}$/.test(raw) ? Number(raw) : 0;
  return pageSizeOptions(defaultSize).includes(size) ? size : defaultSize;
}

/**
 * The page numbers shown: the first, the last and the current one with its neighbours, gaps are "gap" (1 … 9 10 11 … 20).
 * A single skipped page is shown as its number, not as "…".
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
 * Which items a page shows, e.g. 72 items by 50, page 2 → "51–72 of 72".
 * The page cannot go past the last one, so that a filter does not leave an empty page.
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
