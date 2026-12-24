import type { ReactNode } from 'react';
import type { ExpenseCategory } from '../api/types.ts';

// The icon of an expense category, cut out of paper like the others (Icon.tsx). The word is always somewhere near.
const ink = { fill: 'currentColor', stroke: 'none' } as const;
const pale = { fill: 'currentColor', stroke: 'none', fillOpacity: 0.2 } as const;

const drawings: Record<ExpenseCategory, ReactNode> = {
  // A petrol pump
  Fuel: (
    <>
      <path {...pale} d="M4 3h10v18H4Z" />
      <path d="M4 21V3h10v18M2 21h14M14 12h2.5v5.5h3.800V8.5L17 5" />
      <path {...ink} d="M6.5 5.800h5v4.400h-5Z" />
    </>
  ),
  // A fork and a knife
  Meals: <path {...ink} d="M4 2h1.600v6h1.300V2h1.600v6h1.300V2h1.600v7.5L9 12l.5 10H6L6.5 12 4 9.5ZM15 2c3.5 1 5 5 5 11h-2.700L18 22h-3.5Z" />,
  // A car
  Transport: (
    <>
      <path {...pale} d="M2.5 12 5 5.5h14l2.5 6.5v5.5h-19Z" />
      <path d="M2.5 12 5 5.5h14l2.5 6.5v5.5h-19ZM3 11.800h18" />
      <path {...ink} d="M4 17.5h4.5V21H4ZM15.5 17.5H20V21h-4.5ZM5 13.700h3.5v2H5ZM15.5 13.700H19v2h-3.5Z" />
    </>
  ),
  // A bed
  Accommodation: (
    <>
      <path d="M2.5 4v17M2.5 17.5h19M21.5 21v-8l-3-2.5H11v7" />
      <path {...pale} d="M11 10.5h7.5l3 2.5v4.5H11Z" />
      <path {...ink} d="M4.700 11h4.5v4.5H4.700Z" />
    </>
  ),
  // A laptop
  Equipment: (
    <>
      <path {...pale} d="M4 4h16v11H4Z" />
      <path d="M4 15V4h16v11" />
      <path {...ink} d="M1.5 16.5h21L20.5 20h-17Z" />
    </>
  ),
  // A telephone
  Communications: (
    <>
      <path {...pale} d="M6 2.5h12v19H6Z" />
      <path d="M6 2.5h12v19H6ZM6 17h12" />
      <path {...ink} d="M9.5 2.5h5V5h-5Z" />
    </>
  ),
  // A cup of coffee: a meeting with a client
  ClientEntertainment: (
    <>
      <path {...pale} d="M3.5 9h13L15 18H5Z" />
      <path d="M3.5 9h13L15 18H5ZM16.200 11h4.300l-1 5h-4.200M2 21h16" />
      <path {...ink} d="M6.5 6.5 8 2l1 .5-.8 4ZM11 6.5 12.5 2l1 .5-.8 4Z" />
    </>
  ),
  // A suitcase
  PerDiem: (
    <>
      <path {...pale} d="M2.5 7.5h19V20h-19Z" />
      <path d="M2.5 7.5h19V20h-19ZM8 7.5V3.5h8v4" />
      <path {...ink} d="M5.5 7.5h2.300V20H5.5ZM16.200 7.5h2.300V20h-2.300Z" />
    </>
  ),
  // A box tied with a ribbon
  Other: (
    <>
      <path {...pale} d="M3 8h18v13H3Z" />
      <path d="M3 8h18v13H3ZM3 8l3-5h12l3 5" />
      <path {...ink} d="M10 3h4l.5 5v5L12 11.3 9.5 13V8Z" />
    </>
  ),
};

export function CategoryIcon({ category }: { category: ExpenseCategory }) {
  return (
    <span className="category-icon" aria-hidden="true">
      <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeMiterlimit="10" focusable="false">
        {drawings[category]}
      </svg>
    </span>
  );
}
