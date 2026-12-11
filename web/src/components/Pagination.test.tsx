// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination.tsx';

// Puslapiavimas (NF9): serveris grąžina tik vieną puslapį, o šis komponentas leidžia judėti tarp puslapių.
describe('Pagination', () => {
  it('nieko nerodo, kai įrašų nėra', () => {
    const { container } = render(<Pagination page={1} pageSize={50} total={0} onPage={() => {}} />);

    expect(container.textContent).toBe('');
  });

  it('rodo, kuriuos įrašus matai: „Rodoma 51–72 iš 72“', () => {
    render(<Pagination page={2} pageSize={50} total={72} onPage={() => {}} />);

    expect(screen.getByText('Rodoma 51–72 iš 72')).toBeTruthy();
  });

  it('pirmame puslapyje nėra „Ankstesnis“, o paskutiniame – „Kitas“', () => {
    const { rerender } = render(<Pagination page={1} pageSize={50} total={72} onPage={() => {}} />);
    expect(screen.queryByLabelText('Ankstesnis puslapis')).toBeNull();
    expect(screen.getByLabelText('Kitas puslapis')).toBeTruthy();

    rerender(<Pagination page={2} pageSize={50} total={72} onPage={() => {}} />);
    expect(screen.getByLabelText('Ankstesnis puslapis')).toBeTruthy();
    expect(screen.queryByLabelText('Kitas puslapis')).toBeNull();
  });

  it('paspaudus „Kitas“ praneša apie 2 puslapį', async () => {
    const onPage = vi.fn<(page: number) => void>();
    render(<Pagination page={1} pageSize={50} total={72} onPage={onPage} />);

    await userEvent.click(screen.getByLabelText('Kitas puslapis'));

    expect(onPage).toHaveBeenCalledWith(2);
  });
});
