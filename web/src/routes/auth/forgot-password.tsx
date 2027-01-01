import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { authApi } from '@/auth/auth-api';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Text } from '@/components/text';

/** Request a reset link. The confirmation is the same whether or not the email exists (spec 001 FR-006). */
export default function ForgotPassword() {
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await authApi.forgotPassword(email.trim(), i18n.language === 'en' ? 'en' : 'fr');
      setSent(true);
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormScreen title={t('reset.forgotTitle')} subtitle={sent ? undefined : t('reset.forgotBody')} back="/login" onSubmit={() => void submit()}>
      <div aria-live="polite">{sent ? <Text as="p">{t('reset.sent')}</Text> : null}</div>
      {sent ? null : (
        <>
          <TextField label={t('auth.email')} value={email} onChangeText={setEmail} type="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} />
          <ErrorBanner message={error} />
          <Button type="submit" label={t('reset.sendLink')} loading={submitting} disabled={!email.trim()} />
        </>
      )}
    </FormScreen>
  );
}
