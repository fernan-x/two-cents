import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { accountApi } from '@/auth/account-api';
import { ApiError } from '@/auth/api-client';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { InvalidLinkScreen } from '@/components/screens';

import { useLinkToken } from './use-link-token';

/** Opened from the confirmation email. */
export default function ConfirmEmailLink() {
  const { t } = useTranslation();
  const token = useLinkToken();
  const navigate = useNavigate();
  const auth = useAuth();
  const [state, setState] = useState<'working' | 'done' | 'invalid' | 'failed'>('working');
  const started = useRef(false);

  const confirm = async () => {
    setState('working');
    try {
      const { me } = await accountApi.confirmEmail(token);
      if (auth.me?.id === me.id) auth.setMe(me);
      setState('done');
    } catch (e) {
      setState(e instanceof ApiError && e.code !== 'NETWORK' && e.code !== 'INTERNAL' ? 'invalid' : 'failed');
    }
  };
  useEffect(() => {
    // The token works once; effects may run twice.
    if (started.current) return;
    started.current = true;
    void confirm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  switch (state) {
    case 'invalid':
      return (
        <InvalidLinkScreen
          action={auth.status === 'signedIn' ? { label: t('confirm.resend'), onPress: () => void accountApi.resendConfirmation().then(() => navigate('/', { replace: true })) } : undefined}
        />
      );
    case 'done':
      return (
        <FormScreen title={t('confirm.doneTitle')} subtitle={t('confirm.doneBody')}>
          <ButtonLink label={t('common.continue')} to="/" replace />
        </FormScreen>
      );
    case 'failed':
      return (
        <FormScreen>
          <ErrorBanner message={errorMessage(t, new ApiError('NETWORK', 0))} />
          <Button label={t('common.retry')} onClick={() => void confirm()} />
        </FormScreen>
      );
    default:
      return <Loading />;
  }
}
