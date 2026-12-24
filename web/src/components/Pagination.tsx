import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import { pageItems, pageRange, pageSizeOptions } from '../lib/pagination.ts';

// Paging: the first and last page, one step back or forward, the numbers, and the choice of page size.
interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize?: (size: number) => void;
  defaultPageSize?: number;
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, defaultPageSize }: PaginationProps) {
  const { t } = useTranslation();
  const { current, lastPage, first, last } = pageRange(page, pageSize, total);

  if (total === 0) return null;

  return (
    <nav className="pagination" aria-label={t('Pages')}>
      <div className="pagination-info">
        {/* aria-live: after a page change a screen reader announces "Showing 51–72 of 72" */}
        <span className="muted" aria-live="polite">
          {t('{{first}}–{{last}} of {{total}}', { first, last, total })}
        </span>
        {/* With 10 items or fewer there is nothing to choose */}
        {onPageSize && total > 10 && (
          <label className="pager-size">
            {t('Rows per page')}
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
      {/* Only buttons that lead somewhere are shown, a disabled one would only confuse */}
      {lastPage > 1 && (
        <div className="pager">
          {current > 1 && (
            <>
              <button type="button" className="pager-btn" aria-label={t('First page')} onClick={() => onPage(1)}>
                <Icon name="chevronsLeft" />
              </button>
              <button type="button" className="pager-btn" aria-label={t('Previous page')} onClick={() => onPage(current - 1)}>
                <Icon name="chevronLeft" />
                <span className="pager-word">{t('Previous')}</span>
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
                    // The current page is not a button; aria-current is for screen readers
                    <span className="pager-btn is-current" aria-current="page">
                      {item}
                    </span>
                  ) : (
                    <button type="button" className="pager-btn" aria-label={t('Go to page {{item}}', { item })} onClick={() => onPage(item)}>
                      {item}
                    </button>
                  )}
                </li>
              ),
            )}
          </ol>

          {current < lastPage && (
            <>
              <button type="button" className="pager-btn" aria-label={t('Next page')} onClick={() => onPage(current + 1)}>
                <span className="pager-word">{t('Next')}</span>
                <Icon name="chevronRight" />
              </button>
              <button type="button" className="pager-btn" aria-label={t('Last page')} onClick={() => onPage(lastPage)}>
                <Icon name="chevronsRight" />
              </button>
            </>
          )}
        </div>
      )}
    </nav>
  );
}
