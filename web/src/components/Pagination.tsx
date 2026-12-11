import { pageItems, pageRange, pageSizeOptions } from '../lib/pagination.ts';

// ============================================================================
// Pagination.tsx – puslapiavimas po sąrašu. Komponentas nieko nežino apie išlaidas: gauna skaičius (kuris puslapis,
// kiek vienam puslapiui, kiek iš viso) ir praneša, kai pasirenkamas puslapis (onPage).
// Kai puslapių daug (pvz., 20), „Ankstesnis / Kitas“ neužtenka – nereikia spausti 19 kartų, todėl yra:
// «  (į pradžią)  ‹ Ankstesnis  1 … 9 10 11 … 20  Kitas ›  »  (į pabaigą). Numeriai leidžia šokti tiesiai į puslapį.
// Kodėl puslapiuojame: NF9 – sąrašas turi likti greitas ir su tūkstančiais išlaidų; serveris vėliau grąžins tik vieną puslapį.
// ============================================================================
interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  // Jei paduota – šalia rodomas pasirinkimas „Rodyti po 25 / 50 / 100“. defaultPageSize – kad numatytasis dydis būtų sąraše.
  onPageSize?: (size: number) => void;
  defaultPageSize?: number;
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, defaultPageSize }: PaginationProps) {
  const { current, lastPage, first, last } = pageRange(page, pageSize, total);

  // Nėra įrašų – puslapiavimo nereikia (lentelės vietoje rodomas tuščias vaizdas)
  if (total === 0) return null;

  return (
    // <nav> su pavadinimu – skaitytuvas žino, kad tai puslapių navigacija
    <nav className="pagination" aria-label="Puslapiai">
      <div className="pagination-info">
        {/* aria-live="polite" – pakeitus filtrą ar puslapį skaitytuvas pats paskelbia naują „Rodoma 51–72 iš 72“ */}
        <span className="muted" aria-live="polite">
          Rodoma {first}–{last} iš {total}
        </span>
        {/* Iki 10 įrašų pasirinkti nėra ko (mažiausias dydis – 10), todėl „Rodyti po“ nerodome */}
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
      {/* Mygtukai rodomi TIK kai yra kur eiti: pirmame puslapyje nėra „į pradžią“ ir „Ankstesnis“, paskutiniame – „Kitas“
          ir „į pabaigą“, o jei puslapis vienintelis – nėra nieko. Išjungtas („pilkas“) mygtukas tik klaidintų: atrodo, kad
          kažką galima padaryti. */}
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
                // „…“ – praleisti puslapiai; ekrano skaitytuvui nereikalingas
                <li key={`gap-${index}`} className="pager-gap" aria-hidden="true">
                  …
                </li>
              ) : (
                <li key={item}>
                  {item === current ? (
                    // Einamasis puslapis – ne mygtukas (jau esame jame); aria-current pasako skaitytuvui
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
