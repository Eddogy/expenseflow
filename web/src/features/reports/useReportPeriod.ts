import { useSearchParams } from 'react-router';
import { currentYearLt } from '../../lib/format.ts';
import { parseId } from '../../lib/params.ts';

// The year and month of a report live in the address, so a report can be sent as a link and "back" returns to it.

const YEARS_BACK = 10; // accounting documents are kept for 10 years

export interface ReportPeriod {
  year: number;
  month: number | null; // 1–12, null when not chosen
  hasOlder: boolean;
  hasNewer: boolean;
}

/** A wrong value in the address (?month=13) is the same as none. Digits only: Number('1e1') would be 10. */
export function useReportPeriod(): ReportPeriod {
  const [params] = useSearchParams();
  const thisYear = currentYearLt();
  const askedYear = parseId(params.get('year') ?? '') ?? 0;
  const askedMonth = parseId(params.get('month') ?? '') ?? 0;
  const year = askedYear >= thisYear - YEARS_BACK && askedYear <= thisYear ? askedYear : thisYear;
  return {
    year,
    month: askedMonth >= 1 && askedMonth <= 12 ? askedMonth : null,
    hasOlder: year > thisYear - YEARS_BACK,
    hasNewer: year < thisYear,
  };
}
