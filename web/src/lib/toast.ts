// Trumpi pranešimai apačioje; atskirai nuo komponento, kad veiktų Fast Refresh.

export type ToastKind = 'success' | 'danger';

export interface ToastMessage {
  id: number;
  text: string;
  kind: ToastKind;
}

let listener: ((toast: ToastMessage) => void) | null = null;
let counter = 0;

/** Parodo pranešimą apačioje, pvz., po veiksmo, kai puslapis nesikeičia. */
export function showToast(text: string, kind: ToastKind = 'success') {
  counter += 1;
  listener?.({ id: counter, text, kind });
}

/** ToastHost užsiregistruoja kaip gavėjas; grąžina atsijungimo funkciją. */
export function listenToasts(show: (toast: ToastMessage) => void): () => void {
  listener = show;
  return () => {
    if (listener === show) listener = null;
  };
}
