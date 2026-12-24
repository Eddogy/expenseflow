// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';
import { DateField } from './DateField.tsx';

const language = i18next.language;
afterEach(() => i18next.changeLanguage(language));

const weekdays = () => [...document.querySelectorAll('.date-weekdays span')].map((day) => day.textContent);

describe('DateField', () => {
  it('names the days of the week in the language chosen a moment ago', async () => {
    await i18next.changeLanguage('en');
    render(<DateField label="From" value="2026-11-19" onChange={vi.fn<(value: string) => void>()} />);
    fireEvent.click(screen.getByRole('textbox'));
    const english = weekdays();
    await act(() => i18next.changeLanguage('lt'));
    expect(weekdays()).toHaveLength(7);
    expect(weekdays()).not.toEqual(english);
  });

  it('tells the page only about a real date', () => {
    const onChange = vi.fn<(value: string) => void>();
    render(<DateField label="From" value="" onChange={onChange} />);
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: '20260230' } });
    expect((field as HTMLInputElement).value).toBe('2026-02-30');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: '20260228' } });
    expect(onChange).toHaveBeenCalledWith('2026-02-28');
  });
});
