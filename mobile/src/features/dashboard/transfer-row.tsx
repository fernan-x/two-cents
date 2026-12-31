import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DashboardMember, DashboardResponse, TransferView } from '@two-cents/shared/contracts';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Spacing } from '@/constants/theme';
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
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      client.setQueryData<DashboardResponse>(key, (old) =>
        old?.state !== 'ready'
          ? old
          : { ...old, members: old.members.map((m) => (m.membershipId === membershipId ? { ...m, transfer: { ...m.transfer, ...mark } } : m)) },
      );
    },
    onError: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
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

/** The planned transfer to the joint account and whether it was made (FR-012, FR-013). */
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

  const state = (
    <View style={styles.state}>
      <Icon name={done ? 'radioOn' : 'radioOff'} size={22} themeColor={done ? 'success' : 'textSecondary'} />
      <View style={styles.flex}>
        {mine ? <ThemedText type="smallBold">{t('dashboard.transfer.done')}</ThemedText> : null}
        {/* My own empty box already says "not done". */}
        {mine && !done ? null : <ThemedText type="small">{text}</ThemedText>}
      </View>
    </View>
  );
  return (
    <View>
      <Figure
        figure={{ type: 'transfer', membershipId: member.membershipId }}
        label={t('dashboard.figures.transfer')}
        name={nameOf(member.membershipId)}
        minor={transfer.plannedMinor}
      />
      {mine ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={done ? `${t('dashboard.transfer.done')}, ${text}` : t('dashboard.transfer.done')}
          accessibilityState={{ checked: done, disabled, busy: mark.isPending }}
          disabled={disabled}
          onPress={() => mark.mutate(done ? null : transfer.plannedMinor)}
          style={{ opacity: disabled ? 0.6 : 1 }}>
          {state}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={`${nameOf(member.membershipId)}, ${text}`}>
          {state}
        </View>
      )}
      {mine && done && transfer.doneMinor !== transfer.plannedMinor ? (
        <Button variant="secondary" label={t('dashboard.transfer.update')} disabled={disabled} onPress={() => mark.mutate(transfer.plannedMinor)} />
      ) : null}
      {mine && !online ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('dashboard.transfer.offline')}
        </ThemedText>
      ) : null}
      <ErrorBanner message={mark.error ? (stale ? t('dashboard.transfer.changed') : errorMessage(t, mark.error)) : null} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  state: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: MinTouchTarget },
});
