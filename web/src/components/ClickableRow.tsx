import type { MouseEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router';

// Paspaudžiama lentelės eilutė, kurioje vis tiek galima pažymėti ir kopijuoti tekstą.
interface ClickableRowProps {
  to: string;
  state?: unknown; // „iš kur atėjai“, kad veiktų „Atgal“
  className?: string; // pvz., „is-leaving“ – eilutė išnyksta
  onAnimationEnd?: () => void;
  children: ReactNode;
}

export function ClickableRow({ to, state, className, onAnimationEnd, children }: ClickableRowProps) {
  const navigate = useNavigate();

  const open = (event: MouseEvent<HTMLTableRowElement>) => {
    // Tik paprastas kairysis paspaudimas; kitiems atvejams yra tikra nuoroda
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    // Mygtukai, nuorodos, laukai ir [data-copy] langeliai eilutės neatidaro
    if (target.closest('a, button, input, select, textarea, label, summary, [data-copy]') !== null) return;

    // Pažymėtas tekstas – neatidarome, kad jį būtų galima nukopijuoti
    const selection = window.getSelection();
    if (selection !== null && !selection.isCollapsed && selection.toString().trim() !== '') return;

    void navigate(to, { state });
  };

  return (
    // Tik pelės patogumas: klaviatūra ir skaitytuvas naudoja tikrą nuorodą eilutės viduje
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <tr className={className ? `row-clickable ${className}` : 'row-clickable'} onClick={open} onAnimationEnd={onAnimationEnd}>
      {children}
    </tr>
  );
}
