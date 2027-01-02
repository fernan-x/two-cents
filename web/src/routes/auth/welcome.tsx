import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/auth-store';
import { ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { PageTitle } from '@/components/page-title';
import { ProviderButtons } from '@/components/provider-buttons';
import { Text } from '@/components/text';

/** First screen when signed out. */
export default function Welcome() {
  const { t } = useTranslation();
  const { endReason, clearEndReason } = useAuth();
  return (
    <FormScreen>
      <div className="flex flex-col gap-2 pt-12 pb-6">
        <PageTitle type="title">{t('common.appName')}</PageTitle>
        <Text as="p" color="muted">
          {t('auth.tagline')}
        </Text>
      </div>
      <ErrorBanner message={endReason ? t(`auth.sessionEnded.${endReason}`) : null} />
      <ProviderButtons />
      <ButtonLink label={t('auth.createAccount')} to="/sign-up" onClick={clearEndReason} />
      <ButtonLink label={t('auth.signIn')} variant="secondary" to="/login" onClick={clearEndReason} />
    </FormScreen>
  );
}
