import type { ReactNode } from 'react';
import type { ExpenseCategory } from '../api/types.ts';

// The icon of an expense category, on a 24×24 grid. Decoration: the word of the category is always somewhere near.
const drawings: Record<ExpenseCategory, ReactNode> = {
  // A petrol pump
  Fuel: <path d="M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M3.5 21h12M7.5 7h4v4h-4ZM14 12h1.5a2 2 0 0 1 2 2v2.5a1.5 1.5 0 0 0 3 0V9.5L17.5 6.5" />,
  // A fork and a knife
  Meals: <path d="M7 3v18M4 3v4.5a3 3 0 0 0 6 0V3M17 21v-7M17 14h-2.5V7.5C14.5 5 15.5 3 17 3Z" />,
  // A car
  Transport: <path d="M4 16.5v-4l2-5.5a2 2 0 0 1 1.9-1.3h8.2A2 2 0 0 1 18 7l2 5.5v4M4 12.5h16M3.5 16.5h17M6 16.5v2M18 16.5v2" />,
  // A bed
  Accommodation: <path d="M3 19V5M3 16h18M21 19v-5a3 3 0 0 0-3-3h-7v5M7 12.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z" />,
  // A laptop
  Equipment: <path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5V15H4V6.5A1.5 1.5 0 0 1 5.5 5ZM2.5 18.5h19" />,
  // A telephone
  Communications: <path d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5ZM10.5 18.5h3" />,
  // A cup of coffee: a meeting with a client
  ClientEntertainment: <path d="M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 11.5h1.5a2.25 2.25 0 0 1 0 4.5H17M8 3.5v3M12.5 3.5v3" />,
  // A box
  Other: <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5ZM3.5 7.5 12 12l8.5-4.5M12 12v9" />,
};

export function CategoryIcon({ category }: { category: ExpenseCategory }) {
  return (
    <span className="category-icon" aria-hidden="true">
      <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {drawings[category]}
      </svg>
    </span>
  );
}
