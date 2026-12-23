import { useId, type ReactNode } from 'react';
import type { ExpenseStatus } from '../api/types.ts';
import { CROSS, RECEIPT, TICK } from './Icon.tsx';

// A status is a small receipt with the mark of the person who had it last: still empty, ticked, crossed out, with money.
// The mark is a hole in the paper (the mask), so it has the colour of whatever is behind.

const marks: Record<ExpenseStatus, ReactNode> = {
  Submitted: null,
  Approved: <path d={TICK} transform="translate(5.6 5.4) scale(.55)" />,
  Rejected: <path d={CROSS} transform="translate(5.6 5.4) scale(.54)" />,
  Paid: <path d="M16.2 8.3a5 5 0 1 0 0 7.4M6.3 10.7h6.7M6.3 13.4h6.2" fill="none" stroke="black" strokeWidth="1.8" />,
};

export function StatusIcon({ status }: { status: ExpenseStatus }) {
  const mark = marks[status];
  const id = `${useId()}-mark`;
  return (
    <svg className="icon status-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {mark === null ? (
        // Nobody has touched it yet: only the outline and the printed lines
        <path d={`${RECEIPT}M8.2 9.5h7.6M8.2 13.2h4.6`} fill="none" stroke="currentColor" strokeWidth="1.9" />
      ) : (
        <>
          <mask id={id}>
            <rect width="24" height="24" fill="white" />
            {mark}
          </mask>
          <path d={RECEIPT} fill="currentColor" stroke="currentColor" strokeWidth="1.9" mask={`url(#${id})`} />
        </>
      )}
    </svg>
  );
}
