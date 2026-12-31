import type { BreakdownRow } from '@two-cents/shared/domain';
import { figureBreakdown } from '@two-cents/shared/domain';
import { type Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Amount, spokenAmount } from '@/components/amount';
import { FormScreen } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { FontFamily, MinTouchTarget, Spacing } from '@/constants/theme';
import { formatDay } from '@/features/budgets/format';
import { useNames } from '@/features/dashboard/context';
import { figureTitle, parseFigure } from '@/features/dashboard/figure-title';
import { dashboardInput } from '@/features/dashboard/local-dashboard';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { EmptyNote } from '@/features/mascot/empty-note';
import { useLargeText } from '@/hooks/use-large-text';

/** What a number is made of (US5, FR-011): the rows add up to it, from data already on the device. */
export default function BreakdownScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const large = useLargeText();
  const { budgetId, month: monthStart, figure: raw } = useLocalSearchParams<{ budgetId: string; month: string; figure: string }>();
  const { data, month, rows, today } = useDashboard(budgetId, monthStart);
  const names = useNames(budgetId, month);
  const figure = useMemo(() => parseFigure(raw), [raw]);
  const breakdown = useMemo(
    () => (figure && month && data?.state === 'ready' ? figureBreakdown(figure, dashboardInput(month, rows, data, today)) : null),
    [figure, month, rows, data, today],
  );

  if (!figure || !breakdown || !month)
    return (
      <FormScreen>
        <ThemedText themeColor="textSecondary">{t('dashboard.breakdown.unavailable')}</ThemedText>
      </FormScreen>
    );

  const title = figureTitle(t, figure, names, month.month.status === 'closed');
  const describe = (r: BreakdownRow): { label: string; detail: string; path?: string } => {
    switch (r.kind) {
      case 'income':
        return { label: r.label ?? t('planning.defaultIncome'), detail: names.nameOf(r.membershipId), path: `/months/${monthStart}/income` };
      case 'transaction':
        return { label: r.label, detail: formatDay(r.date, i18n.language), path: `/transactions/${r.id}?monthStart=${monthStart}` };
      case 'private':
        return { label: t('dashboard.breakdown.privateOf', { name: names.nameOf(r.membershipId) }), detail: '' };
      case 'line': {
        const basis = t(r.basis === 'planned' ? 'dashboard.breakdown.planned' : 'dashboard.breakdown.actual');
        return {
          label: r.label,
          detail: r.ownerMembershipId ? t('dashboard.breakdown.owner', { basis, name: names.nameOf(r.ownerMembershipId) }) : basis,
          // An actual opens its transactions, a planned amount opens the plan.
          path: r.basis === 'actual' ? `/months/${monthStart}/envelope/${r.id}` : `/months/${monthStart}`,
        };
      }
    }
  };

  return (
    <FormScreen>
      <Stack.Screen options={{ title: t('dashboard.breakdown.title') }} />
      <ThemedText style={styles.title} accessibilityRole="header">
        {title}
      </ThemedText>
      <View testID="breakdown-total" style={[styles.row, large && styles.stacked]}>
        <ThemedText type="smallBold">{t('dashboard.breakdown.total')}</ThemedText>
        <Amount minor={breakdown.total.toString()} currency={month.currency} style={styles.total} />
      </View>
      {breakdown.rows.length === 0 ? <EmptyNote budgetId={budgetId} text={t('dashboard.breakdown.empty')} /> : null}
      {breakdown.rows.length ? (
        <Card style={{ gap: 0 }}>
          {breakdown.rows.map((r, i) => {
            const { label, detail, path } = describe(r);
            const minor = r.amount.toString();
            return (
              <Pressable
                key={`${r.kind}:${r.id}:${i}`}
                accessible
                accessibilityRole={path ? 'button' : undefined}
                accessibilityLabel={[label, detail, spokenAmount(t, minor, month.currency, i18n.language)].filter(Boolean).join(', ')}
                disabled={!path}
                onPress={() => {
                  // iOS would stack the next screen as a second sheet without a back button.
                  router.back();
                  router.push(`/budgets/${budgetId}${path}` as Href);
                }}
                style={({ pressed }) => [styles.row, large && styles.stacked, { opacity: pressed ? 0.6 : 1 }]}>
                <View style={large ? undefined : styles.flex}>
                  <ThemedText numberOfLines={2}>{label}</ThemedText>
                  {detail ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {detail}
                    </ThemedText>
                  ) : null}
                </View>
                <Amount minor={minor} currency={month.currency} type="smallBold" />
              </Pressable>
            );
          })}
        </Card>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, lineHeight: 26, fontFamily: FontFamily.bold },
  total: { fontSize: 22, lineHeight: 30, fontFamily: FontFamily.bold },
  row: { minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, paddingVertical: Spacing.one },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  flex: { flex: 1 },
});
