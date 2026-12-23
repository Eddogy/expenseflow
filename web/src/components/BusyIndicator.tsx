import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigation } from 'react-router';

// The busy sign (a bar and the cursor) while the user waits for an answer.

// Quick actions do not show the sign, so that nothing flickers
const DELAY_MS = 200;

export function BusyIndicator() {
  // Background refreshes do not count: people wait only for what is not on the screen yet
  const loading = useIsFetching({ predicate: (q) => q.state.data === undefined });
  const saving = useIsMutating();
  const navigating = useNavigation().state !== 'idle';
  const busy = loading + saving > 0 || navigating;
  const [shown, setShown] = useState(false);

  useEffect(() => {
    // Shown after a pause, hidden at once
    const timer = window.setTimeout(() => setShown(busy), busy ? DELAY_MS : 0);
    return () => window.clearTimeout(timer);
  }, [busy]);

  // The cursor of the whole page changes through a class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('is-busy', shown);
  }, [shown]);

  return shown ? <div className="busy-bar" aria-hidden="true" /> : null;
}
