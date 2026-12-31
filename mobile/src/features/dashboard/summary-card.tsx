import type { MonthStatus } from '@two-cents/shared/contracts';
import type { SharedSummary } from '@two-cents/shared/domain';
import type { ComponentRef, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ProgressBar } from '@/components/ui';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { formatDate, formatMinor } from '@/features/budgets/format';
import { monthTitle } from '@/features/planning/month-label';
import { formatPermille } from '@/features/tracking/tracking-cards';
import { useTheme } from '@/hooks/use-theme';

/**
 * The picture that is shared, exactly as previewed (FR-027). It only receives the output of
 * `forSharing`, which holds no private label (FR-028).
 */
export function SummaryCard({
  ref,
  summary,
  period,
  status,
  today,
  currency,
  nameOf,
  onSize,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  summary: SharedSummary;
  period: { start: string; end: string };
  status: MonthStatus;
  today: string;
  currency: string;
  nameOf: (membershipId: string) => string;
  onSize?: (size: { width: number; height: number }) => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const money = (v: bigint) => formatMinor(v.toString(), currency, i18n.language);
  const spentOf = (spent: bigint, planned: bigint) => t('dashboard.share.spentOf', { spent: money(spent), planned: money(planned) });
  const { household: h, members } = summary.figures;
  const closed = status === 'closed';
  return (
    <View
      ref={ref}
      // Android would otherwise flatten the view, and there would be nothing to capture.
      collapsable={false}
      onLayout={(e) => onSize?.({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={[styles.card, { backgroundColor: theme.background }]}>
      <View>
        <ThemedText style={styles.title}>{monthTitle(period, i18n.language)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t(`planning.status.${status}`)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {closed ? t('dashboard.days.final') : t('dashboard.share.provisional', { date: formatDate(`${today}T12:00:00Z`, i18n.language) })}
        </ThemedText>
      </View>

      <Block title={t('dashboard.figures.household')}>
        <Line label={t('dashboard.figures.income')} value={money(h.countedIncome)} />
        {h.otherIncome !== 0n ? <Line label={t('dashboard.figures.other_income')} value={money(h.otherIncome)} /> : null}
        <Line label={t('dashboard.figures.planned')} value={money(h.planned)} />
        <Line label={t('dashboard.figures.spent')} value={money(h.spent)} />
        <Line label={t(closed ? 'dashboard.figures.left_over_final' : 'dashboard.figures.left_over')} value={money(h.leftOver)} />
      </Block>

      {members.map((m) => (
        <Block key={m.membershipId} title={nameOf(m.membershipId)}>
          <Line label={t('dashboard.figures.whats_left')} value={money(m.whatsLeft)} alert={m.overrun ? t('planning.overrun') : undefined} />
          <Line label={t('dashboard.figures.transfer')} value={money(m.transferPlanned)} />
          <Line label={t('dashboard.figures.personal_spent')} value={money(m.personalSpent)} />
        </Block>
      ))}

      {summary.envelopes.length ? (
        <Block title={t('dashboard.envelopes.title')}>
          {summary.envelopes.map((e) => (
            <View key={e.lineId} style={styles.envelope}>
              <Line
                label={e.label}
                value={spentOf(e.spent, e.planned)}
                alert={e.level === 'over' ? t('dashboard.envelopes.over', { amount: money(e.over) }) : undefined}
              />
              <ProgressBar value={e.progressPermille / 1000} tone={e.level === 'over' ? 'danger' : e.level === 'warning' ? 'warning' : 'success'} />
            </View>
          ))}
        </Block>
      ) : null}

      <Block title={t('dashboard.groups.title')}>
        {summary.groups
          .filter((g) => g.totals.plannedAll !== 0n || g.totals.actual !== 0n)
          .map((g) => (
            <Line key={g.group} label={t(`tracking.screen.groups.${g.group}`)} value={spentOf(g.totals.actual, g.totals.plannedAll)} />
          ))}
        {summary.private ? <Line label={t('dashboard.share.private')} value={spentOf(summary.private.spent, summary.private.planned)} /> : null}
      </Block>

      {h.plannedSavings !== 0n || h.saved !== 0n ? (
        <Block title={t('dashboard.savings.title')}>
          {members.map((m) => (
            <Line key={m.membershipId} label={nameOf(m.membershipId)} value={spentOf(m.saved, m.plannedSavings)} />
          ))}
          {h.savedPermille !== null ? <Line label={t('dashboard.savings.rate')} value={formatPermille(h.savedPermille, i18n.language)} /> : null}
        </Block>
      ) : null}
    </View>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.block, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.blockTitle} accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

/** The text of the picture is real text here, so a screen reader reads the preview in full. */
function Line({ label, value, alert }: { label: string; value: string; alert?: string }) {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel={[label, value, alert].filter(Boolean).join(', ')}>
      <View style={styles.line}>
        <ThemedText type="small" style={styles.shrink}>
          {label}
        </ThemedText>
        <ThemedText type="smallBold" style={styles.numbers}>
          {value}
        </ThemedText>
      </View>
      {alert ? (
        <View style={styles.alert}>
          <Icon name="alert" size={14} color={theme.danger} />
          <ThemedText type="small">{alert}</ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.three },
  title: { fontSize: 24, lineHeight: 30, fontFamily: FontFamily.bold },
  block: { borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two },
  blockTitle: { fontSize: 16, lineHeight: 22, fontFamily: FontFamily.semibold },
  envelope: { gap: Spacing.one },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Spacing.two },
  shrink: { flexShrink: 1 },
  numbers: { fontVariant: ['tabular-nums'] },
  alert: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
