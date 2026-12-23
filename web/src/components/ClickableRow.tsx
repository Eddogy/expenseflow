import type { MouseEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router';

// A clickable table row whose text can still be selected and copied.
interface ClickableRowProps {
  to: string;
  state?: unknown; // where the user came from, so that "Back" works
  className?: string; // e.g. "is-leaving": the row fades away
  onAnimationEnd?: () => void;
  children: ReactNode;
}

export function ClickableRow({ to, state, className, onAnimationEnd, children }: ClickableRowProps) {
  const navigate = useNavigate();

  const open = (event: MouseEvent<HTMLTableRowElement>) => {
    // Only a plain left click; for everything else there is a real link
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    // Buttons, links, fields and [data-copy] cells do not open the row
    if (target.closest('a, button, input, select, textarea, label, summary, [data-copy]') !== null) return;

    // Some text is selected, so do not open: the user wants to copy it
    const selection = window.getSelection();
    if (selection !== null && !selection.isCollapsed && selection.toString().trim() !== '') return;

    void navigate(to, { state });
  };

  return (
    // Only a convenience for the mouse: the keyboard and screen readers use the real link inside the row
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <tr className={className ? `row-clickable ${className}` : 'row-clickable'} onClick={open} onAnimationEnd={onAnimationEnd}>
      {children}
    </tr>
  );
}
