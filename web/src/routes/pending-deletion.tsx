import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/auth-store';
import { useSignOut } from '@/auth/sign-out';
import { deletionApi } from '@/auth/deletion-api';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';

/** Signing in during the 7-day grace period lands here. */
export default function PendingDeletion() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const { signOut, signingOut } = useSignOut();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const at = auth.me?.deletionScheduledAt;
  const date = at ? new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(at)) : '';

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      auth.setMe(await deletionApi.cancel());
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormScreen title={t('deletion.pendingTitle')} subtitle={t('deletion.pendingBody', { date })}>
      <ErrorBanner message={error} />
      <Button label={t('deletion.cancel')} loading={busy} onClick={() => void cancel()} />
      <Button label={t('settings.signOut')} variant="link" loading={signingOut} onClick={() => void signOut()} />
    </FormScreen>
  );
}
