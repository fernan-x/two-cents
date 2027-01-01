import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/auth-store';
import { useRequireConfirmedEmail } from '@/auth/require-confirmed-email';
import { Button, ButtonLink, FormScreen } from '@/components/form';
import { Text } from '@/components/text';
import { UnconfirmedEmailBanner } from '@/components/unconfirmed-email-banner';

/** A person with no budget creates one or joins with a code. */
export default function OnboardingChoose() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const { allowed } = useRequireConfirmedEmail();
  return (
    <FormScreen title={t('onboarding.title', { name: me?.firstName ?? '' })} subtitle={t('onboarding.subtitle')}>
      <ButtonLink label={t('onboarding.createBudget')} to="/budgets/new" />
      {allowed ? (
        <ButtonLink label={t('onboarding.joinWithCode')} variant="secondary" to="/onboarding/join-code" />
      ) : (
        <>
          <Button label={t('onboarding.joinWithCode')} variant="secondary" disabled />
          <Text as="p" type="small">
            {t('confirm.requiredToJoin')}
          </Text>
        </>
      )}
      <UnconfirmedEmailBanner />
      <ButtonLink label={t('settings.title')} variant="link" to="/settings" />
    </FormScreen>
  );
}
