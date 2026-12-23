import { render, screen } from '@testing-library/react-native';

import { StatusBadge } from './StatusBadge';

// The status is shown as a word, not only by colour or shape.

describe('StatusBadge', () => {
  it.each([
    ['Submitted', 'Submitted'],
    ['Approved', 'Approved'],
    ['Rejected', 'Rejected'],
    ['Paid', 'Paid'],
  ] as const)('%s → "%s"', async (status, label) => {
    await render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeOnTheScreen();
  });
});
