import { useCallback, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { type Location, useBlocker } from 'react-router';

import { useDialogs } from '@/components/dialogs';

type Leaves = (from: Location, to: Location) => boolean;
/** Forms with typed changes now on the page. The router accepts one blocker only, so they share it. */
const unsaved = new Map<string, Leaves>();

const otherPage: Leaves = (from, to) => from.pathname !== to.pathname;

/**
 * Asks before typed changes are lost, by a link, Back, closing a panel or the tab (contracts/browser.md).
 * Call the returned function once saved, just before leaving.
 */
export function useUnsavedGuard(dirty: boolean, leaves: Leaves = otherPage): () => void {
  const id = useId();
  const latest = useRef(leaves);
  useEffect(() => {
    latest.current = leaves;
  });
  useEffect(() => {
    if (!dirty) return;
    unsaved.set(id, (from, to) => latest.current(from, to));
    return () => void unsaved.delete(id);
  }, [dirty, id]);
  return useCallback(() => void unsaved.delete(id), [id]);
}

/** Once, inside the router. */
export function UnsavedGuard() {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  /** The forms the blocked navigation would leave. */
  const left = useRef<string[]>([]);
  const blocker = useBlocker(
    useCallback(({ currentLocation, nextLocation }: { currentLocation: Location; nextLocation: Location }) => {
      left.current = [...unsaved].filter(([, leaves]) => leaves(currentLocation, nextLocation)).map(([id]) => id);
      return left.current.length > 0;
    }, []),
  );
  const latest = useRef(blocker);
  useEffect(() => {
    latest.current = blocker;
  });
  const asking = useRef(false);
  // Follows each blocked navigation, not "is blocked": React may draw an answer and the next attempt
  // at once, and the second question would never be asked.
  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return;
    asking.current = true;
    void dialogs
      .confirm({ title: t('web.unsaved.title'), body: t('web.unsaved.body'), confirm: t('web.unsaved.leave'), cancel: t('web.unsaved.stay'), destructive: true })
      .then((leave) => {
        asking.current = false;
        if (leave) {
          // Now, not once they are off the page: the next navigation must not ask about them again.
          left.current.forEach((id) => unsaved.delete(id));
          latest.current.proceed?.();
        } else latest.current.reset?.();
      });
  }, [blocker, dialogs, t]);
  useEffect(() => {
    // The browser shows its own words.
    const ask = (e: BeforeUnloadEvent) => {
      if (unsaved.size) e.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, []);
  return null;
}
