// Short messages at the bottom; apart from the component, so that Fast Refresh works.

export type ToastKind = 'success' | 'danger';

export interface ToastMessage {
  id: number;
  text: string;
  kind: ToastKind;
}

let listener: ((toast: ToastMessage) => void) | null = null;
let counter = 0;

/** Shows a message at the bottom, e.g. after an action that does not change the page. */
export function showToast(text: string, kind: ToastKind = 'success') {
  counter += 1;
  listener?.({ id: counter, text, kind });
}

/** ToastHost registers itself as the receiver; returns a function that disconnects it. */
export function listenToasts(show: (toast: ToastMessage) => void): () => void {
  listener = show;
  return () => {
    if (listener === show) listener = null;
  };
}
