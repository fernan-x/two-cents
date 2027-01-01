import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { accountApi } from '@/auth/account-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';

/** Shown until the email is confirmed; offers to resend the link. */
export function UnconfirmedEmailBanner() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  if (!me || me.emailConfirmed) return null;

  const resend = async () => {
    setStatus('sending');
    setError(null);
    try {
      await accountApi.resendConfirmation();
      setStatus('sent');
    } catch (e) {
      setError(errorMessage(t, e));
      setStatus('idle');
    }
  };
  return (
    <div className="flex flex-col gap-1 rounded-md bg-warning-background p-4">
      <Text as="p" color="warning" className="flex gap-2">
        <Icon name="mail" className="mt-0.5" />
        <span className="min-w-0">{t('confirm.banner', { email: me.email })}</span>
      </Text>
      <div aria-live="polite">
        {status === 'sent' ? (
          <Text as="p" type="small" color="warning">
            {t('confirm.sent')}
          </Text>
        ) : null}
        {error ? (
          <Text as="p" type="small" color="danger">
            {error}
          </Text>
        ) : null}
      </div>
      {status !== 'sent' ? <Button label={t('confirm.resend')} variant="link" loading={status === 'sending'} onClick={() => void resend()} /> : null}
    </div>
  );
}
