import { useEffect, useRef, useState } from 'react';

// Išskleidžiamas langelis be HTML „popover“: iOS 16 jo nepalaiko ir langelio nebūtų galima uždaryti.
export function useDropdown() {
  const [open, setOpen] = useState(false);
  // Mygtukas ir langelis: paspaudimas jų viduje langelio neuždaro
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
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
