import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigation } from 'react-router';

// Užimtumo ženklas (juostelė ir žymeklis), kai naudotojas laukia atsakymo.

// Greiti veiksmai ženklo nerodo, kad nemirgėtų
const DELAY_MS = 200;

export function BusyIndicator() {
  // Fono atnaujinimai neskaičiuojami – laukiama tik to, ko dar nėra ekrane
  const loading = useIsFetching({ predicate: (q) => q.state.data === undefined });
  const saving = useIsMutating();
  const navigating = useNavigation().state !== 'idle';
  const busy = loading + saving > 0 || navigating;
  const [shown, setShown] = useState(false);

  useEffect(() => {
    // Rodoma po pauzės, slepiama iškart
    const timer = window.setTimeout(() => setShown(busy), busy ? DELAY_MS : 0);
    return () => window.clearTimeout(timer);
  }, [busy]);

  // Žymeklis keičiamas visam puslapiui per klasę ant <html>
  useEffect(() => {
    document.documentElement.classList.toggle('is-busy', shown);
  }, [shown]);

  return shown ? <div className="busy-bar" aria-hidden="true" /> : null;
}
