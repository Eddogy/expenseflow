// Išlaidų paieška sąraše: ieškoma pagal pardavėją, aprašymą, projektą, dokumento Nr., numerį ir sumą.
import type { ExpenseListItem } from '@/api/types';

import { formatMoney } from './format';

/** Mažosiomis raidėmis ir be tarpų kraštuose – kad „CIRCLE“ ir „circle“ rastų tą patį. */
function normalize(text: string): string {
  return text.trim().toLocaleLowerCase('lt');
}

/** Ar išlaida tinka paieškai; tuščia paieška tinka visoms. Keli žodžiai – turi rastis visi (bet kuria tvarka). */
export function matchesSearch(item: ExpenseListItem, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalize(
    [item.vendorName, item.description, item.projectCode, item.projectName, item.receiptNumber, `#${item.id}`, formatMoney(item.amount)].join(' '),
  );
  return words.every((word) => haystack.includes(word));
}
