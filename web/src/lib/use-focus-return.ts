import { useMemo, useRef } from 'react';

/**
 * Gives the focus back to what opened a dialog. Radix only does it for its own trigger elements;
 * ours are opened by code. Pass both handlers to the dialog's content.
 */
export function useFocusReturn() {
  const opener = useRef<HTMLElement | null>(null);
  return useMemo(
    () => ({
      remember: () => {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      },
      restore: (e: Event) => {
        e.preventDefault();
        if (opener.current?.isConnected) opener.current.focus();
      },
    }),
    [],
  );
}
