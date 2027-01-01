import { PASSWORD_MIN_LENGTH, validatePasswordPolicy } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { authApi } from '@/auth/auth-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen, PasswordField, TextField } from '@/components/form';
import { ProviderButtons } from '@/components/provider-buttons';
import { signUpPrompt } from '@/features/budgets/pending-invite';

/** Email + password sign-up. */
export default function SignUp() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const canSubmit = email.trim() !== '' && firstName.trim() !== '' && validatePasswordPolicy(password).ok && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await authApi.signUp({
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        locale: i18n.language === 'en' ? 'en' : 'fr',
      });
      signUpPrompt.mark();
      await auth.acceptAuthResult(result);
    } catch (e) {
      setError(e);
    } finally {
      setSubmitting(false);
    }
  }

  const emailInUse = error instanceof ApiError && error.code === 'EMAIL_IN_USE';
  return (
    <FormScreen title={t('auth.signUpTitle')} back="/welcome" onSubmit={() => void submit()}>
      <ProviderButtons />
      <TextField label={t('auth.email')} value={email} onChangeText={setEmail} type="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} />
      <TextField label={t('auth.firstName')} hint={t('auth.firstNameHint')} value={firstName} onChangeText={setFirstName} name="given-name" autoComplete="given-name" maxLength={50} />
      <PasswordField
        label={t('auth.password')}
        hint={t('auth.passwordHint', { count: PASSWORD_MIN_LENGTH })}
        value={password}
        onChangeText={setPassword}
        name="new-password"
        autoComplete="new-password"
      />
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
      {emailInUse ? (
        <div className="flex flex-wrap gap-2">
          <ButtonLink label={t('auth.signIn')} variant="link" to="/login" replace />
          <ButtonLink label={t('auth.forgotPassword')} variant="link" to="/forgot-password" replace />
        </div>
      ) : null}
      <Button type="submit" label={t('auth.createAccount')} loading={submitting} disabled={!canSubmit} />
    </FormScreen>
  );
}
