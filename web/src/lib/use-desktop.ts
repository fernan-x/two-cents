import { useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(min-width: 1024px)');

/** For the few parts that are built differently from 1024 px. Never for anything holding typed text: styles do that. */
export const useIsDesktop = (): boolean =>
  useSyncExternalStore(
    (onChange) => {
      const q = query();
      q.addEventListener('change', onChange);
      return () => q.removeEventListener('change', onChange);
    },
    () => query().matches,
  );
