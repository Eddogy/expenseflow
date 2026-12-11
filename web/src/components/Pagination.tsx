import { pageItems, pageRange, pageSizeOptions } from '../lib/pagination.ts';

// Puslapiavimas: « ‹ 1 … 9 10 11 … 20 › » ir puslapio dydžio pasirinkimas (NF9).
interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize?: (size: number) => void;
  defaultPageSize?: number;
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, defaultPageSize }: PaginationProps) {
  const { current, lastPage, first, last } = pageRange(page, pageSize, total);

  if (total === 0) return null;

  return (
    <nav className="pagination" aria-label="Puslapiai">
      <div className="pagination-info">
        {/* aria-live – pakeitus puslapį skaitytuvas paskelbia „Rodoma 51–72 iš 72“ */}
        <span className="muted" aria-live="polite">
          Rodoma {first}–{last} iš {total}
        </span>
        {/* Iki 10 įrašų dydžio pasirinkti nėra ko */}
        {onPageSize && total > 10 && (
          <label className="pager-size">
            Rodyti po
            <select className="input" value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))}>
              {pageSizeOptions(defaultPageSize ?? pageSize).map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {/* Rodomi tik mygtukai, kuriais yra kur eiti – išjungtas mygtukas tik klaidintų */}
      {lastPage > 1 && (
        <div className="pager">
          {current > 1 && (
            <>
              <button type="button" className="pager-btn" aria-label="Pirmas puslapis" onClick={() => onPage(1)}>
                «
              </button>
              <button type="button" className="pager-btn" aria-label="Ankstesnis puslapis" onClick={() => onPage(current - 1)}>
                <span aria-hidden="true">‹</span>
                <span className="pager-word">Ankstesnis</span>
              </button>
            </>
          )}

          <ol className="pager-pages">
            {pageItems(current, lastPage).map((item, index) =>
              item === 'gap' ? (
                <li key={`gap-${index}`} className="pager-gap" aria-hidden="true">
                  …
                </li>
              ) : (
                <li key={item}>
                  {item === current ? (
                    // Einamasis puslapis – ne mygtukas; aria-current skaitytuvui
                    <span className="pager-btn is-current" aria-current="page">
                      {item}
                    </span>
                  ) : (
                    <button type="button" className="pager-btn" aria-label={`Eiti į ${item} puslapį`} onClick={() => onPage(item)}>
                      {item}
                    </button>
                  )}
                </li>
              ),
            )}
          </ol>

          {current < lastPage && (
            <>
              <button type="button" className="pager-btn" aria-label="Kitas puslapis" onClick={() => onPage(current + 1)}>
                <span className="pager-word">Kitas</span>
                <span aria-hidden="true">›</span>
              </button>
              <button type="button" className="pager-btn" aria-label="Paskutinis puslapis" onClick={() => onPage(lastPage)}>
                »
              </button>
            </>
          )}
        </div>
      )}
    </nav>
  );
}
