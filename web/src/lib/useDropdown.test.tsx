// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useDropdown } from './useDropdown.ts';

// Išskleidžiamas langelis (varpelis, naudotojo meniu) veikia ir senuose iPhone, kur nėra HTML „popover“:
// atsidaro paspaudus mygtuką, užsidaro paspaudus šalia arba Esc.
function Demo() {
  const { open, ref, toggle } = useDropdown();
  return (
    <div>
      <div ref={ref}>
        <button type="button" onClick={toggle}>
          Atidaryti
        </button>
        <div hidden={!open}>Langelis</div>
      </div>
      <p>Šalia</p>
    </div>
  );
}

describe('useDropdown', () => {
  it('pradžioje uždarytas, mygtukas atidaro ir uždaro', async () => {
    render(<Demo />);
    expect(screen.getByText('Langelis').hidden).toBe(true);

    await userEvent.click(screen.getByText('Atidaryti'));
    expect(screen.getByText('Langelis').hidden).toBe(false);

    await userEvent.click(screen.getByText('Atidaryti'));
    expect(screen.getByText('Langelis').hidden).toBe(true);
  });

  it('užsidaro paspaudus šalia', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByText('Atidaryti'));
    await userEvent.click(screen.getByText('Šalia'));
    expect(screen.getByText('Langelis').hidden).toBe(true);
  });

  it('užsidaro Esc klavišu', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByText('Atidaryti'));
    await userEvent.keyboard('{Escape}');
    expect(screen.getByText('Langelis').hidden).toBe(true);
  });

  it('paspaudimas pačiame langelyje jo neuždaro', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByText('Atidaryti'));
    await userEvent.click(screen.getByText('Langelis'));
    expect(screen.getByText('Langelis').hidden).toBe(false);
  });
});
