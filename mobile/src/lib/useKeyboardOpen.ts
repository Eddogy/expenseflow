import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** Whether the keyboard covers the lower part of the screen: then there is no room for pictures. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const listeners = [Keyboard.addListener('keyboardDidShow', () => setOpen(true)), Keyboard.addListener('keyboardDidHide', () => setOpen(false))];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return open;
}
