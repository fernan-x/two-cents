import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDialogs } from '@/components/dialogs';
import { outbox } from '@/storage/outbox';

import { useAuth } from './auth-store';
import { setEraseQuestion } from './session';

/** Signs out, after a warning when unsent changes would be lost (FR-042). */
export function useSignOut() {
  const auth = useAuth();
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const [signingOut, setSigningOut] = useState(false);
  const signOut = useCallback(async () => {
    const count = (await outbox.read().catch(() => [])).length;
    if (
      count > 0 &&
      !(await dialogs.confirm({ title: t('web.outbox.signOutTitle'), body: t('web.outbox.signOutBody', { count }), confirm: t('web.outbox.signOutConfirm'), destructive: true }))
    )
      return;
    setSigningOut(true);
    await auth.signOut();
  }, [auth, dialogs, t]);
  return { signOut, signingOut };
}

/** Asks before someone signs in over another member's unsent changes. */
export function useEraseQuestion(): void {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  useEffect(() => {
    setEraseQuestion((count) => dialogs.confirm({ title: t('web.outbox.otherTitle'), body: t('web.outbox.otherBody', { count }), confirm: t('web.outbox.otherConfirm'), destructive: true }));
    return () => setEraseQuestion(async () => false);
  }, [dialogs, t]);
}
