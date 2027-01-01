import { useTranslation } from 'react-i18next';

import { accountApi } from '@/auth/account-api';
import { useAuth } from '@/auth/auth-store';
import { deletionApi } from '@/auth/deletion-api';
import { ButtonLink, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { InvalidLinkScreen } from '@/components/screens';

import { LinkFailed } from './link-failed';
import { useLinkAction } from './use-link-action';
import { useLinkToken } from './use-link-token';

/** Opened from the "deletion scheduled" email (spec 001 US8). */
export default function CancelDeletionLink() {
  const { t } = useTranslation();
  const token = useLinkToken();
  const auth = useAuth();
  const { state, run } = useLinkAction(async () => {
    await deletionApi.cancelByLink(token);
    // This browser may be signed in to that account, and still think it is being deleted.
    if (auth.status === 'pendingDeletion') await accountApi.me().then(auth.setMe, () => undefined);
  });

  if (state === 'working') return <Loading />;
  if (state === 'failed') return <LinkFailed onRetry={() => void run()} />;
  if (state === 'invalid') return <InvalidLinkScreen />;
  const signedIn = auth.status === 'signedIn';
  return (
    <FormScreen title={t('deletion.cancelledTitle')} subtitle={signedIn ? undefined : t('deletion.cancelledBody')}>
      <ButtonLink label={signedIn ? t('common.continue') : t('auth.signIn')} to={signedIn ? '/' : '/login'} replace />
    </FormScreen>
  );
}
