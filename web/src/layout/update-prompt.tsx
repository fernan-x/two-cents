import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const TOAST = 'new-version';
/** How often an open page looks for a new version. */
const CHECK = 60 * 60 * 1000;

/** Something typed and not saved: a reload would lose it. */
export const hasTypedText = (root: ParentNode = document) =>
  [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=checkbox],[type=radio],[type=file],[type=hidden]), textarea')].some((f) => f.value !== f.defaultValue || (f.value !== '' && f.matches(':focus')));

/** Installs the service worker, and offers a new version once it is ready and nothing typed would be lost. */
export function UpdatePrompt() {
  const { t } = useTranslation();
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const workers = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | undefined;
    let accepted = false;
    const offer = () => {
      if (!registration?.waiting || hasTypedText()) return;
      toast(t('web.updateReady'), {
        id: TOAST,
        duration: Infinity,
        action: {
          label: t('web.updateAction'),
          onClick: () => {
            accepted = true;
            registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
          },
        },
      });
    };
    const changed = () => {
      // Accepted in another tab: this one keeps its own version until it is reloaded.
      if (accepted) window.location.reload();
    };
    workers.addEventListener('controllerchange', changed);
    void workers
      .register('/sw.js')
      .then((r) => {
        registration = r;
        offer();
      })
      // Private window or refused storage: the app works online.
      .catch(() => undefined);
    // Also catches the end of an installation, and a form that was finished.
    const wait = setInterval(offer, 5000);
    const look = setInterval(() => void registration?.update().catch(() => undefined), CHECK);
    return () => {
      workers.removeEventListener('controllerchange', changed);
      clearInterval(wait);
      clearInterval(look);
    };
  }, [t]);
  return null;
}
