import { PASSWORD_MIN_LENGTH, validatePasswordPolicy } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ApiError } from '@/auth/api-client';
import { authApi } from '@/auth/auth-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen, PasswordField } from '@/components/form';
import { InvalidLinkScreen } from '@/components/screens';

import { useLinkToken } from './use-link-token';

/** Opened from the reset email. */
export default function ResetPassword() {
  const { t } = useTranslation();
  const token = useLinkToken();
  const navigate = useNavigate();
  const auth = useAuth();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [state, setState] = useState<'form' | 'done' | 'invalid'>('form');
  const [error, setError] = useState<string | null>(null);
  const canSubmit = validatePasswordPolicy(password).ok && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await authApi.resetPassword(token, password);
      setState('done');
      // Every session ended on the server, this browser's included.
      if (auth.status !== 'signedOut') await auth.forgetSession('password_changed');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'TOKEN_INVALID') setState('invalid');
      else setError(errorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  if (state === 'invalid') return <InvalidLinkScreen action={{ label: t('reset.newLink'), onPress: () => void navigate('/forgot-password', { replace: true }) }} />;
  if (state === 'done')
    return (
      <FormScreen title={t('reset.doneTitle')} subtitle={t('reset.doneBody')}>
        <ButtonLink label={t('auth.signIn')} to="/login" replace />
      </FormScreen>
    );
  return (
    <FormScreen title={t('reset.newTitle')} onSubmit={() => void submit()}>
      <PasswordField
        label={t('reset.newPassword')}
        hint={t('auth.passwordHint', { count: PASSWORD_MIN_LENGTH })}
        value={password}
        onChangeText={setPassword}
        name="new-password"
        autoComplete="new-password"
      />
      <ErrorBanner message={error} />
      <Button type="submit" label={t('reset.save')} loading={submitting} disabled={!canSubmit} />
    </FormScreen>
  );
}
