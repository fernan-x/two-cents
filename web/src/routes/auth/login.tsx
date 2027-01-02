import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { authApi } from '@/auth/auth-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen, PasswordField, TextField } from '@/components/form';
import { ProviderButtons } from '@/components/provider-buttons';

/** Email + password login. Errors never say which field was wrong (spec 001 FR-006). */
export default function Login() {
  const { t } = useTranslation();
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSubmit = email.trim() !== '' && password !== '' && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await auth.acceptAuthResult(await authApi.login({ email: email.trim(), password }));
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormScreen title={t('auth.signIn')} back="/welcome" onSubmit={() => void submit()}>
      <ProviderButtons />
      <TextField label={t('auth.email')} value={email} onChangeText={setEmail} type="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} />
      <PasswordField label={t('auth.password')} value={password} onChangeText={setPassword} name="password" autoComplete="current-password" />
      <ErrorBanner message={error} />
      <Button type="submit" label={t('auth.signIn')} loading={submitting} disabled={!canSubmit} />
      <ButtonLink label={t('auth.forgotPassword')} variant="link" to="/forgot-password" />
    </FormScreen>
  );
}
