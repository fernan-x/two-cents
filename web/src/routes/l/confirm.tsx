import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { accountApi } from '@/auth/account-api';
import { useAuth } from '@/auth/auth-store';
import { ButtonLink, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { InvalidLinkScreen } from '@/components/screens';

import { LinkFailed } from './link-failed';
import { useLinkAction } from './use-link-action';
import { useLinkToken } from './use-link-token';

/** Opened from the confirmation email. */
export default function ConfirmEmailLink() {
  const { t } = useTranslation();
  const token = useLinkToken();
  const navigate = useNavigate();
  const auth = useAuth();
  const { state, run } = useLinkAction(async () => {
    const { me } = await accountApi.confirmEmail(token);
    if (auth.me?.id === me.id) auth.setMe(me);
  });

  if (state === 'working') return <Loading />;
  if (state === 'failed') return <LinkFailed onRetry={() => void run()} />;
  if (state === 'invalid')
    return (
      <InvalidLinkScreen
        action={auth.status === 'signedIn' ? { label: t('confirm.resend'), onPress: () => void accountApi.resendConfirmation().then(() => navigate('/', { replace: true })) } : undefined}
      />
    );
  return (
    <FormScreen title={t('confirm.doneTitle')} subtitle={t('confirm.doneBody')}>
      <ButtonLink label={t('common.continue')} to="/" replace />
    </FormScreen>
  );
}
