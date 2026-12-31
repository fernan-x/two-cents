import type { RecentTxn } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { spokenAmount } from '@/components/amount';
import { ThemedText } from '@/components/themed-text';
import { FontFamily, MinTouchTarget, Spacing } from '@/constants/theme';
import { formatDay } from '@/features/budgets/format';
import { useLargeText } from '@/hooks/use-large-text';

import { useDash } from './context';

/** One transaction in a dashboard list, opening its details. */
export function TxnRow({ txn }: { txn: RecentTxn }) {
  const { t, i18n } = useTranslation();
  const { d, money, nameOf, lineName, openTransaction } = useDash();
  const large = useLargeText();
  const detail = [
    formatDay(txn.date, i18n.language),
    txn.lineId ? lineName(txn.lineId) : t('tracking.unassigned'),
    txn.payer.kind === 'joint' ? t('tracking.jointAccount') : nameOf(txn.payer.membershipId),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${txn.label}, ${spokenAmount(t, txn.amountMinor, d.currency, i18n.language)}, ${detail}`}
      onPress={() => openTransaction(txn.id)}
      style={({ pressed }) => [styles.row, large && styles.stacked, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={large ? undefined : styles.text}>
        <ThemedText numberOfLines={1}>{txn.label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {detail}
        </ThemedText>
      </View>
      <ThemedText numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>{money(txn.amountMinor)}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  text: { flex: 1 },
  amount: { fontFamily: FontFamily.semibold, fontVariant: ['tabular-nums'] },
});
