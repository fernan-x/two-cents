import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ApiError } from '@/auth/api-client';
import { authApi } from '@/auth/auth-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { appleAvailable, prepareApple, signInWithApple } from '@/auth/providers/apple';
import { googleAvailable, renderGoogleButton } from '@/auth/providers/google';
import { pendingProviderLink } from '@/auth/providers/pending-link';
import { Button, ErrorBanner } from '@/components/form';
import { signUpPrompt } from '@/features/budgets/pending-invite';

/** Sign in with Apple and Google; each is hidden when this server is not set up for it. */
export function ProviderButtons() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locale = i18n.language === 'en' ? 'en' : 'fr';

  async function run(provider: 'apple' | 'google', idToken?: string) {
    setError(null);
    setBusy(true);
    try {
      let result;
      if (provider === 'apple') {
        const credential = await signInWithApple();
        if (!credential) return;
        result = await authApi.apple({ ...credential, locale });
      } else {
        result = await authApi.google({ idToken: idToken!, locale });
      }
      // A provider sign-in without any budget is treated as a new account (FR-016a).
      if (!result.me.hasBudget) signUpPrompt.mark();
      await auth.acceptAuthResult(result);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'LINK_REQUIRED' && e.details.linkToken) {
        pendingProviderLink.set({ linkToken: e.details.linkToken, emailHint: e.details.emailHint ?? '', provider });
        void navigate('/link-account');
        return;
      }
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (appleAvailable) void prepareApple().catch(() => undefined);
  }, []);

  if (!appleAvailable && !googleAvailable) return null;
  return (
    <div className="flex flex-col gap-2">
      {appleAvailable ? <Button label={t('web.continueWithApple')} loading={busy} className="bg-text text-background" onClick={() => void run('apple')} /> : null}
      {googleAvailable ? <GoogleButton onToken={(idToken) => void run('google', idToken)} onError={() => setError(t('errors.NETWORK'))} /> : null}
      <ErrorBanner message={error} />
    </div>
  );
}

/** Google's own button: the only one it gives an identity token through. */
export function GoogleButton(props: { onToken: (idToken: string) => void; onError: () => void }) {
  const { i18n } = useTranslation();
  const place = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const language = i18n.language === 'en' ? 'en' : 'fr';
  useEffect(() => {
    void renderGoogleButton(place.current!, {
      language,
      dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
      onToken: (idToken) => latest.current.onToken(idToken),
    }).catch(() => latest.current.onError());
  }, [language]);
  return <div ref={place} className="flex min-h-11 justify-center" />;
}
