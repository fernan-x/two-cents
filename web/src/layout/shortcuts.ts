import { useEffect, useRef, useState } from 'react';

import { appState } from '@/storage/app-state';

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="menu"]') !== null);
const dialogOpen = () => document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;

/** Runs `action` on a single key, unless the member is typing, a dialog is open or shortcuts are off. */
export function useShortcut(key: string, action: () => void, enabled = true): void {
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });
  useEffect(() => {
    if (!enabled) return;
    const pressed = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== key || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented || isTyping(e.target) || dialogOpen()) return;
      // Read when pressed: another tab may have turned them off.
      void appState.shortcutsOn().then((on) => on && !dialogOpen() && latest.current());
    };
    document.addEventListener('keydown', pressed);
    return () => document.removeEventListener('keydown', pressed);
  }, [key, enabled]);
}

/** A single key must be possible to turn off (WCAG 2.1.4). */
export function useShortcutsSetting() {
  const [on, setOn] = useState(true);
  useEffect(() => void appState.shortcutsOn().then(setOn), []);
  return {
    shortcutsOn: on,
    setShortcutsOn: (next: boolean) => {
      setOn(next);
      void appState.setShortcutsOn(next);
    },
  };
}
