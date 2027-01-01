import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DashboardMember, DashboardResponse, TransferView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { CheckboxRow } from '@/components/ui/checkbox';
import { formatDay } from '@/features/budgets/format';

import { dashboardApi } from './api';
import { useDash } from './context';
import { Figure } from './figure';
import { dashboardKeys } from './query-keys';

/** Ticks or unticks my transfer; the answer updates the figures on hand without waiting for a refresh. */
function useTransferMark(membershipId: string) {
  const client = useQueryClient();
  const { budgetId, d } = useDash();
  const key = dashboardKeys.month(budgetId, d.monthStart);
  return useMutation({
    /** `amountMinor` = what the person sees now; null unticks. */
    mutationFn: async (amountMinor: string | null) => {
      if (amountMinor !== null) return dashboardApi.markTransfer(budgetId, d.monthStart, amountMinor);
      await dashboardApi.unmarkTransfer(budgetId, d.monthStart);
      return { doneMinor: null, doneAt: null };
    },
    onSuccess: (mark) => {
      client.setQueryData<DashboardResponse>(key, (old) =>
        old?.state !== 'ready'
          ? old
          : { ...old, members: old.members.map((m) => (m.membershipId === membershipId ? { ...m, transfer: { ...m.transfer, ...mark } } : m)) },
      );
    },
    // Awaited: on STALE_STATE the new amount shows together with the message.
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
}

function stateText(t: ReturnType<typeof useTranslation>['t'], transfer: TransferView, money: (m: string) => string, language: string): string {
  if (transfer.doneMinor === null) return t('dashboard.transfer.notDone');
  const missing = BigInt(transfer.plannedMinor) - BigInt(transfer.doneMinor);
  if (missing > 0n) return t('dashboard.transfer.more', { amount: money(missing.toString()) });
  if (missing < 0n) return t('dashboard.transfer.excess', { amount: money((-missing).toString()) });
  return t('dashboard.transfer.doneOn', { date: formatDay((transfer.doneAt ?? '').slice(0, 10), language) });
}

/** The planned transfer to the joint account and whether it was made (spec 005 FR-012, FR-013). */
export function TransferRow({ member }: { member: DashboardMember }) {
  const { t, i18n } = useTranslation();
  const { d, isMe, canWrite, online, money, nameOf } = useDash();
  const mark = useTransferMark(member.membershipId);
  const { transfer } = member;
  const done = transfer.doneMinor !== null;
  const nothing = transfer.plannedMinor === '0' && !done;
  const text = nothing ? t('dashboard.transfer.nothing') : stateText(t, transfer, money, i18n.language);
  const mine = isMe(member.membershipId) && canWrite && d.status !== 'closed' && !nothing;
  const disabled = !online || mark.isPending;
  const stale = mark.error instanceof ApiError && mark.error.code === 'STALE_STATE';
  return (
    <div className="flex flex-col">
      <Figure figure={{ type: 'transfer', membershipId: member.membershipId }} label={t('dashboard.figures.transfer')} name={nameOf(member.membershipId)} minor={transfer.plannedMinor} />
      {mine ? (
        <CheckboxRow
          checked={done}
          disabled={disabled}
          onChange={(checked) => mark.mutate(checked ? transfer.plannedMinor : null)}
          label={
            <span className="flex flex-col">
              <Text type="smallBold">{t('dashboard.transfer.done')}</Text>
              {/* My own empty box already says "not done". */}
              {done ? <Text type="small">{text}</Text> : null}
            </span>
          }
        />
      ) : (
        <span className="flex min-h-11 items-center gap-2">
          <Icon name={done ? 'radioOn' : 'radioOff'} size={22} className={done ? 'text-success' : 'text-muted-text'} />
          <Text type="small">{text}</Text>
        </span>
      )}
      {mine && done && transfer.doneMinor !== transfer.plannedMinor ? (
        <Button variant="secondary" label={t('dashboard.transfer.update')} disabled={disabled} onClick={() => mark.mutate(transfer.plannedMinor)} />
      ) : null}
      {mine && !online ? (
        <Text as="p" type="small" color="muted">
          {t('dashboard.transfer.offline')}
        </Text>
      ) : null}
      <ErrorBanner message={mark.error ? (stale ? t('dashboard.transfer.changed') : errorMessage(t, mark.error)) : null} />
    </div>
  );
}
