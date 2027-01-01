import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/auth-store';
import { deletionApi } from '@/auth/deletion-api';
import { errorMessage } from '@/auth/error-message';
import { appleAvailable, prepareApple, signInWithApple } from '@/auth/providers/apple';
import { googleAvailable } from '@/auth/providers/google';
import { useUnsentWarning } from '@/auth/unsent';
import { useDialogs } from '@/components/dialogs';
import { Button, ButtonLink, ErrorBanner, FormScreen, PasswordField } from '@/components/form';
import { Loading } from '@/components/loading';
import { GoogleButton } from '@/components/provider-buttons';
import { Text } from '@/components/text';

/** US8: what will happen, an export if wanted, proof of identity, confirmation (spec 001 FR-041). */
export default function DeleteAccount() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const dialogs = useDialogs();
  const unsentWarning = useUnsentWarning();
  const methods = auth.me?.signInMethods ?? [];
  const withApple = appleAvailable && methods.includes('apple');
  const preview = useQuery({ queryKey: ['me', 'deletion-preview'], queryFn: deletionApi.preview });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (withApple) void prepareApple().catch(() => undefined);
  }, [withApple]);

  const date = (iso: string) => new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'long' }).format(new Date(iso));
  async function confirm(proof: () => Promise<Record<string, unknown> | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = await proof();
      if (!body || !(await unsentWarning())) return;
      const { reauthToken } = await deletionApi.reauthenticate(body);
      await deletionApi.request(reauthToken);
      // The server ended every session.
      await auth.forgetSession('account_deletion');
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  }
  const apple = async () => {
    const credential = await signInWithApple();
    return credential && { provider: 'apple', identityToken: credential.identityToken };
  };
  // Google's own button only says "continue": what follows is asked again.
  const google = (idToken: string) => async () =>
    (await dialogs.confirm({ title: t('deletion.title'), confirm: t('deletion.confirm'), destructive: true })) ? { provider: 'google', idToken } : null;

  return (
    <FormScreen title={t('deletion.title')} back="/settings" onSubmit={() => password && void confirm(async () => ({ password }))}>
      {preview.isPending ? <Loading /> : null}
      <ErrorBanner message={preview.error ? errorMessage(t, preview.error) : null} />
      {preview.data ? (
        <div className="flex flex-col gap-2">
          <Text as="p">{t('deletion.when', { date: date(preview.data.scheduledAt) })}</Text>
          {preview.data.budgetsDeleted.length ? (
            <Text as="p">
              {t('deletion.budgetsDeleted')} {preview.data.budgetsDeleted.map((b) => b.name).join(', ')}
            </Text>
          ) : null}
          {preview.data.budgetsLeft.length ? (
            <Text as="p">
              {t('deletion.budgetsLeft')} {preview.data.budgetsLeft.map((b) => b.name).join(', ')}
            </Text>
          ) : null}
          <Text as="p" color="muted">
            {t('deletion.formerMember')}
          </Text>
        </div>
      ) : null}
      <ButtonLink label={t('deletion.exportFirst')} variant="secondary" to="/settings/export" />
      <Text as="h2" type="smallBold">
        {t('deletion.confirmIdentity')}
      </Text>
      {methods.includes('password') ? (
        <>
          <PasswordField label={t('auth.password')} value={password} onChangeText={setPassword} name="password" autoComplete="current-password" />
          <Button type="submit" label={t('deletion.confirm')} variant="danger" loading={busy} disabled={!password || !preview.data} />
        </>
      ) : null}
      {withApple ? <Button label={t('deletion.confirmWithApple')} variant="danger" disabled={busy || !preview.data} onClick={() => void confirm(apple)} /> : null}
      {googleAvailable && methods.includes('google') && preview.data ? (
        <>
          <Text type="small">{t('deletion.confirmWithGoogle')}</Text>
          <GoogleButton onToken={(idToken) => void confirm(google(idToken))} onError={() => setError(t('errors.NETWORK'))} />
        </>
      ) : null}
      <ErrorBanner message={error} />
    </FormScreen>
  );
}
