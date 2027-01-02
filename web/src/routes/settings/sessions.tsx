import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RevokeOthersResponse, SessionsResponse } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { apiRequest } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { IconLabel } from '@/components/ui';

const QUERY_KEY = ['me', 'sessions'];

/** See signed-in devices and sign them out. */
export default function Sessions() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const dialogs = useDialogs();
  const sessions = useQuery({ queryKey: QUERY_KEY, queryFn: () => apiRequest('GET', '/v1/me/sessions', { schema: SessionsResponse }) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  const revokeOne = useMutation({ mutationFn: (id: string) => apiRequest('DELETE', `/v1/me/sessions/${id}`), onSuccess: refresh });
  const revokeOthers = useMutation({ mutationFn: () => apiRequest('POST', '/v1/me/sessions/revoke-others', { schema: RevokeOthersResponse }), onSuccess: refresh });

  const date = (iso: string) => new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  const error = revokeOne.error ?? revokeOthers.error ?? sessions.error;
  const others = sessions.data?.sessions.filter((s) => !s.current) ?? [];
  const signOutOthers = async () => {
    const title = t('sessions.confirmOthers', { count: others.length });
    if (await dialogs.confirm({ title, confirm: t('sessions.signOutOthers'), destructive: true })) revokeOthers.mutate();
  };

  return (
    <FormScreen title={t('sessions.title')} back="/settings">
      {sessions.isPending ? <Loading /> : null}
      <ul className="flex flex-col gap-3 empty:hidden">
        {sessions.data?.sessions.map((s) => (
          <li key={s.id} className="flex flex-col gap-0.5 rounded-md bg-background-element p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex min-w-0 items-center gap-1">
                <Icon name={s.platform === 'web' ? 'globe' : 'phone'} size={18} />
                <Text as="h2" type="smallBold">
                  {s.deviceName}
                </Text>
              </span>
              {s.current ? <IconLabel icon="check" label={t('sessions.thisDevice')} color="success" /> : null}
            </div>
            <Text type="small" color="muted">
              {t(`sessions.platform.${s.platform}`)} · {t('sessions.signedIn', { date: date(s.signedInAt) })}
            </Text>
            <Text type="small" color="muted">
              {t('sessions.lastActive', { date: date(s.lastActiveAt) })}
            </Text>
            {!s.current ? (
              <Button
                label={t('sessions.signOutDevice')}
                aria-label={`${t('sessions.signOutDevice')}, ${s.deviceName}`}
                variant="link"
                loading={revokeOne.isPending && revokeOne.variables === s.id}
                onClick={() => revokeOne.mutate(s.id)}
              />
            ) : null}
          </li>
        ))}
      </ul>
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
      {others.length > 0 ? <Button label={t('sessions.signOutOthers')} variant="secondary" loading={revokeOthers.isPending} onClick={() => void signOutOthers()} /> : null}
    </FormScreen>
  );
}
