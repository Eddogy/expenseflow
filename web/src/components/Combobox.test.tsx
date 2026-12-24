// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Combobox } from './Combobox.tsx';

const options = [
  { value: '1', label: 'Circle K' },
  { value: '2', label: 'Viada' },
  { value: '3', label: 'Žukausko dirbtuvės' },
];

function show(value: string) {
  const onChange = vi.fn<(value: string) => void>();
  render(<Combobox label="Vendor" value={value} onChange={onChange} options={options} />);
  const field = screen.getByRole('combobox', { name: 'Vendor' });
  const type = (text: string) => fireEvent.change(field, { target: { value: text } });
  const names = () => screen.queryAllByRole('option').map((o) => o.textContent);
  return { field, type, names, onChange };
}

describe('Combobox', () => {
  it('finds a name without Lithuanian letters and chooses it with Enter', () => {
    const { field, type, names, onChange } = show('');
    fireEvent.click(field);
    type('zukausko');
    expect(names()).toEqual(['Žukausko dirbtuvės']);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('3');
  });

  it('searches only for what was typed after the chosen name', () => {
    const { type, names } = show('1');
    type('Circle Kv'); // the list is closed and the caret stands after "Circle K"
    expect(names()).toEqual(['Viada', 'Žukausko dirbtuvės']);
  });

  it('opens the whole list when a letter of the chosen name is deleted', () => {
    const { type, names } = show('1');
    type('Circle ');
    expect(names()).toHaveLength(4); // "All" and the three vendors
  });
});
