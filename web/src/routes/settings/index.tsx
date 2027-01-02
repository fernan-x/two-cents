import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/auth-store';
import { useSignOut } from '@/auth/sign-out';
import { Button, ButtonLink, FormScreen } from '@/components/form';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { UnconfirmedEmailBanner } from '@/components/unconfirmed-email-banner';
import { NotificationSetting } from '@/features/notifications/notification-setting';
import { useShortcutsSetting } from '@/layout/shortcuts';

/** Account settings hub. */
export default function Settings() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const { signOut, signingOut } = useSignOut();
  const { shortcutsOn, setShortcutsOn } = useShortcutsSetting();
  return (
    <FormScreen back="/">
      <div className="flex flex-col gap-1">
        <PageTitle name={t('settings.title')}>{me?.firstName}</PageTitle>
        <Text as="p" color="muted">
          {me?.email}
        </Text>
      </div>
      <UnconfirmedEmailBanner />
      <ButtonLink label={t('profile.title')} variant="secondary" to="/settings/profile" />
      <ButtonLink label={t('sessions.title')} variant="secondary" to="/settings/sessions" />
      <ButtonLink label={t('export.title')} variant="secondary" to="/settings/export" />
      <NotificationSetting />
      <SwitchRow label={t('web.shortcuts')} hint={t('web.shortcutsHint')} checked={shortcutsOn} onChange={setShortcutsOn} />
      <ButtonLink label={t('deletion.title')} variant="link" to="/settings/delete-account" />
      <Button
        label={t('settings.signOut')}
        variant="secondary"
        loading={signingOut}
        onClick={() => void signOut()}
      />
    </FormScreen>
  );
}
