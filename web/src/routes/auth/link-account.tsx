import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';

import { authApi } from '@/auth/auth-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { pendingProviderLink } from '@/auth/providers/pending-link';
import { Button, ErrorBanner, FormScreen, PasswordField } from '@/components/form';
import { Text } from '@/components/text';

/** Prove you own the existing account before Apple/Google is linked (spec 001 FR-007). */
export default function LinkAccount() {
  const { t } = useTranslation();
  const auth = useAuth();
  const [link] = useState(pendingProviderLink.get);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'email' | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Opened directly or after a reload: start the sign-in again.
  if (!link) return <Navigate to="/login" replace />;
  const provider = link.provider === 'apple' ? 'Apple' : 'Google';

  const run = async (kind: 'password' | 'email', work: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(null);
    }
  };
  const withPassword = () =>
    run('password', async () => {
      const result = await authApi.linkWithPassword({ linkToken: link.linkToken, password });
      pendingProviderLink.set(null);
      await auth.acceptAuthResult(result);
    });
  const withEmail = () =>
    run('email', async () => {
      await authApi.requestLinkEmail(link.linkToken);
      setEmailSent(true);
    });

  return (
    <FormScreen
      title={t('auth.link.title')}
      subtitle={t('auth.link.body', { email: link.emailHint, provider })}
      back="/login"
      onSubmit={() => password && busy === null && !emailSent && void withPassword()}>
      <div aria-live="polite">{emailSent ? <Text as="p">{t('auth.link.emailSent', { email: link.emailHint })}</Text> : null}</div>
      {emailSent ? null : (
        <>
          <PasswordField label={t('auth.link.passwordLabel')} value={password} onChangeText={setPassword} name="password" autoComplete="current-password" />
          <ErrorBanner message={error} />
          <Button type="submit" label={t('auth.link.withPassword', { provider })} loading={busy === 'password'} disabled={!password || busy !== null} />
          <Button label={t('auth.link.withEmail')} variant="secondary" loading={busy === 'email'} disabled={busy !== null} onClick={() => void withEmail()} />
        </>
      )}
    </FormScreen>
  );
}
