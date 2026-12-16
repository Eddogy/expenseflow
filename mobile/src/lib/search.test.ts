import type { ExpenseListItem } from '@/api/types';

import { matchesSearch } from './search';

const item: ExpenseListItem = {
  id: 8,
  expenseDate: '2026-12-14',
  vendorId: 1,
  vendorName: 'Circle K Kaunas Savanorių',
  projectId: 1,
  projectCode: 'PRJ-2026-001',
  projectName: 'Sandėlio apskaitos sistema',
  category: 'Degalai',
  amount: 58.4,
  vatAmount: 10.14,
  status: 'Pateikta',
  receiptCount: 1,
  description: 'Degalai kelionei į Klaipėdą',
  receiptNumber: 'CK-2026-4471',
};

describe('matchesSearch', () => {
  test('tuščia paieška tinka visoms', () => {
    expect(matchesSearch(item, '   ')).toBe(true);
  });

  test('randa pagal pardavėją, aprašymą, sumą ir numerį nepaisant raidžių dydžio', () => {
    expect(matchesSearch(item, 'circle')).toBe(true);
    expect(matchesSearch(item, 'KLAIPĖD')).toBe(true);
    expect(matchesSearch(item, '58,40')).toBe(true);
    expect(matchesSearch(item, '#8')).toBe(true);
  });

  test('keli žodžiai – turi rastis visi', () => {
    expect(matchesSearch(item, 'circle klaipėdą')).toBe(true);
    expect(matchesSearch(item, 'circle vilnių')).toBe(false);
  });
});
