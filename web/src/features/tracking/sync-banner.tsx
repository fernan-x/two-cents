import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';
import { IconBubble, ListRow } from '@/components/ui';
import { useIsOnline } from '@/features/planning/online';
import { storage } from '@/storage/db';

import { useSyncState } from './use-outbox';

function Notice({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="flex min-h-11 items-center gap-3 py-2">
      <IconBubble icon="alert" tone="warning" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <Text type="row">{title}</Text>
        {detail ? (
          <Text type="detail" color="muted">
            {detail}
          </Text>
        ) : null}
      </span>
    </div>
  );
}

/** Always says how many changes are not sent, and where to settle the refused ones (FR-025). */
export function SyncBanner({ budgetId }: { budgetId: string }) {
  const { t } = useTranslation();
  const online = useIsOnline();
  const { waiting, refused } = useSyncState(budgetId);
  const [keeps, setKeeps] = useState(true);
  useEffect(() => void storage().then((s) => setKeeps(s.persistent)), []);

  // A change usually leaves within a second: no banner for that.
  const [late, setLate] = useState(false);
  const some = waiting.length > 0;
  useEffect(() => {
    if (!some) return setLate(false);
    const timer = setTimeout(() => setLate(true), 1500);
    return () => clearTimeout(timer);
  }, [some]);

  const pending = `/budgets/${budgetId}/transactions/pending`;
  return (
    <div role="status" className="mx-auto flex w-full max-w-160 flex-col gap-2 px-6 pt-2 empty:hidden desktop:max-w-350">
      {refused.length ? <ListRow icon="alert" tone="warning" title={t('tracking.sync.failed')} detail={`${t('tracking.toResolve')} · ${refused.length}`} to={pending} /> : null}
      {some && (late || !online) ? (
        <ListRow icon="clock" tone="primary" title={t('web.outbox.waiting', { count: waiting.length })} detail={online ? t('web.outbox.waitingDetail') : t('web.outbox.offlineDetail')} to={pending} />
      ) : !online ? (
        <Notice title={t('web.outbox.offline')} detail={keeps ? t('web.outbox.offlineDetail') : t('web.memoryOnly')} />
      ) : null}
      {online && !keeps ? <Notice title={t('web.memoryOnly')} /> : null}
    </div>
  );
}
