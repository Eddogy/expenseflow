// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useDropdown } from './useDropdown.ts';

// A drop-down panel (the bell, the user menu) works on old iPhones too, which have no HTML "popover":
// it opens on a click and closes on a click outside or Esc.
function Demo() {
  const { open, ref, toggle } = useDropdown();
  return (
    <div>
      <div ref={ref}>
        <button type="button" onClick={toggle}>Open</button>
        <div hidden={!open}>Panel</div>
      </div>
      <p>Outside</p>
    </div>
  );
}

describe('useDropdown', () => {
  it('starts closed; the button opens and closes it', async () => {
    render(<Demo />);
    expect(screen.getByText('Panel').hidden).toBe(true);

    await userEvent.click(screen.getByText('Open'));
    expect(screen.getByText('Panel').hidden).toBe(false);

    await userEvent.click(screen.getByText('Open'));
    expect(screen.getByText('Panel').hidden).toBe(true);
  });

  it('closes on a click outside', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByText('Open'));
    await userEvent.click(screen.getByText('Outside'));
    expect(screen.getByText('Panel').hidden).toBe(true);
  });

  it('closes on Esc', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByText('Open'));
    await userEvent.keyboard('{Escape}');
    expect(screen.getByText('Panel').hidden).toBe(true);
  });

  it('stays open on a click inside', async () => {
    render(<Demo />);
    await userEvent.click(screen.getByText('Open'));
    await userEvent.click(screen.getByText('Panel'));
    expect(screen.getByText('Panel').hidden).toBe(false);
  });
});
