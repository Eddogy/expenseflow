// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination.tsx';

// Paging: the server returns one page only, and this component lets the user move between pages.
describe('Pagination', () => {
  it('shows nothing when there are no records', () => {
    const { container } = render(<Pagination page={1} pageSize={50} total={0} onPage={() => {}} />);

    expect(container.textContent).toBe('');
  });

  it('says which records you see: "51–72 of 72"', () => {
    render(<Pagination page={2} pageSize={50} total={72} onPage={() => {}} />);

    expect(screen.getByText('51–72 of 72')).toBeTruthy();
  });

  it('has no "Previous" on the first page and no "Next" on the last one', () => {
    const { rerender } = render(<Pagination page={1} pageSize={50} total={72} onPage={() => {}} />);
    expect(screen.queryByLabelText('Previous page')).toBeNull();
    expect(screen.getByLabelText('Next page')).toBeTruthy();

    rerender(<Pagination page={2} pageSize={50} total={72} onPage={() => {}} />);
    expect(screen.getByLabelText('Previous page')).toBeTruthy();
    expect(screen.queryByLabelText('Next page')).toBeNull();
  });

  it('reports page 2 after a click on "Next"', async () => {
    const onPage = vi.fn<(page: number) => void>();
    render(<Pagination page={1} pageSize={50} total={72} onPage={onPage} />);

    await userEvent.click(screen.getByLabelText('Next page'));

    expect(onPage).toHaveBeenCalledWith(2);
  });
});
