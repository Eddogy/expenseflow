import { useEffect, useRef, useState } from 'react';

// A drop-down panel without HTML "popover": iOS 16 does not support it, and the panel could not be closed.
export function useDropdown() {
  const [open, setOpen] = useState(false);
  // The button and the panel: a click inside them does not close the panel
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The panel disappears together with the focus, so the focus goes back to the button
      if (ref.current?.contains(document.activeElement)) ref.current.querySelector<HTMLElement>('[aria-expanded]')?.focus();
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return { open, ref, toggle: () => setOpen((o) => !o), close: () => setOpen(false) };
}
