import { render, screen } from '@testing-library/react-native';

import { StatusBadge } from './StatusBadge';

// Būsena rodoma žodžiu lietuviškai, ne tik spalva ar forma.

describe('StatusBadge', () => {
  it.each([
    ['Pateikta', 'Pateikta'],
    ['Patvirtinta', 'Patvirtinta'],
    ['Atmesta', 'Atmesta'],
    ['Apmoketa', 'Apmokėta'],
  ] as const)('%s → „%s“', async (status, label) => {
    await render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeOnTheScreen();
  });
});
