import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { Button, ButtonLink, FormScreen } from '@/components/form';

/** Unknown address, or something the member cannot see: never says which (contracts/browser.md). */
export function NotFound() {
  const { t } = useTranslation();
  return (
    <FormScreen title={t('web.notFoundTitle')} subtitle={t('web.notFoundBody')}>
      <ButtonLink label={t('web.home')} to="/" />
    </FormScreen>
  );
}

/** A screen that fails to load or to draw. */
export function CrashScreen() {
  const { t } = useTranslation();
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <FormScreen title={t('web.crashTitle')} subtitle={t('web.crashBody')}>
      <Button label={t('web.reload')} onClick={() => window.location.reload()} />
    </FormScreen>
  );
}

/** Temporary: an address of the phone app whose screen is not ported yet (contracts/parity.md). */
export function NotPorted() {
  const { t } = useTranslation();
  return (
    <FormScreen title={t('web.notFoundTitle')} subtitle={t('web.notPorted')}>
      <ButtonLink label={t('web.home')} to="/" />
    </FormScreen>
  );
}

/** Nothing is saved in this browser and the server cannot be reached (spec 005 R5). */
export function ConnectionNeeded({ onRetry }: { onRetry: () => Promise<void> }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  return (
    <main>
      <FormScreen title={t('auth.connectionNeeded.title')} subtitle={t('auth.connectionNeeded.body')}>
        <Button
          label={t('common.retry')}
          loading={loading}
          onClick={() => {
            setLoading(true);
            void onRetry().finally(() => setLoading(false));
          }}
        />
      </FormScreen>
    </main>
  );
}

/** Shown for any expired, used or superseded email link. */
export function InvalidLinkScreen({ action }: { action?: { label: string; onPress: () => void } }) {
  const { t } = useTranslation();
  return (
    <FormScreen title={t('links.invalidTitle')} subtitle={t('links.invalidBody')}>
      {action ? <Button label={action.label} onClick={action.onPress} /> : null}
      <ButtonLink label={t('common.back')} variant="link" to="/" replace />
    </FormScreen>
  );
}
