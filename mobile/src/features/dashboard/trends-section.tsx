import type { TrendsView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { MonthBars } from '@/components/charts/month-bars';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionHeader } from '@/components/ui';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { monthTitle } from '@/features/planning/month-label';
import { formatPermille } from '@/features/tracking/tracking-cards';

import { useDash } from './context';
import { EmptySection } from './empty-section';
import { useTrends } from './use-dashboard';

/** Up to six months ending with the one shown (FR-024). Absent until loaded: nothing above moves. */
export function TrendsSection({ onMonth }: { onMonth: (start: string) => void }) {
  const { t, i18n } = useTranslation();
  const { budgetId, d, money, householdTitle } = useDash();
  const trends = useTrends(budgetId, d.monthStart, true).data;
  if (!trends) return null;
  const title = householdTitle(t('dashboard.trends.title'));
  if (trends.months.length < 2)
    return (
      <>
        <SectionHeader title={title} />
        <EmptySection text={t('dashboard.empty.trends')} />
      </>
    );
  const chart = (value: 'countedIncomeMinor' | 'savedMinor') =>
    trends.months.map((m) => {
      const label = monthTitle({ start: m.monthStart, end: m.monthEnd }, i18n.language);
      const amount = money(m[value]);
      return { key: m.monthStart, label, value: m[value], text: amount, accessibilityLabel: t('dashboard.trends.monthValue', { month: label, amount }), onPress: () => onMonth(m.monthStart) };
    });
  return (
    <>
      <SectionHeader title={title} />
      <Card>
        <ThemedText type="smallBold">{t('dashboard.trends.spent')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('dashboard.groups.legend')}
        </ThemedText>
        <MonthBars
          rows={trends.months.map((m) => {
            const label = monthTitle({ start: m.monthStart, end: m.monthEnd }, i18n.language);
            const [spent, planned] = [money(m.spentMinor), money(m.plannedMinor)];
            return {
              key: m.monthStart,
              label,
              value: m.spentMinor,
              planned: m.plannedMinor,
              text: t('dashboard.share.spentOf', { spent, planned }),
              accessibilityLabel: t('dashboard.trends.monthSpent', { month: label, spent, planned }),
              onPress: () => onMonth(m.monthStart),
            };
          })}
        />
      </Card>
      <Card>
        <ThemedText type="smallBold">{t('dashboard.trends.income')}</ThemedText>
        <MonthBars rows={chart('countedIncomeMinor')} />
      </Card>
      <Card>
        <ThemedText type="smallBold">{t('dashboard.trends.saved')}</ThemedText>
        <MonthBars rows={chart('savedMinor')} />
      </Card>
      <Changes trends={trends} />
    </>
  );
}

function Changes({ trends }: { trends: TrendsView }) {
  const { t, i18n } = useTranslation();
  const { d, money, categoryName, openFigure } = useDash();
  if (trends.changes.length === 0) return null;
  return (
    <Card>
      <ThemedText type="smallBold">{t('dashboard.trends.changes')}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {trends.comparedDays === null ? t('dashboard.trends.comparedFull') : t('dashboard.trends.compared', { count: trends.comparedDays })}
      </ThemedText>
      {trends.changes.map((c) => {
        const name = categoryName(c.categoryId);
        const up = BigInt(c.currentMinor) >= BigInt(c.previousMinor);
        const percent = c.permille === null ? null : `${c.permille > 0 ? '+' : ''}${formatPermille(c.permille, i18n.language)}`;
        const text = percent === null ? t('dashboard.trends.new', { name }) : t('dashboard.trends.change', { name, percent });
        const amounts = t('dashboard.trends.amounts', { previous: money(c.previousMinor), current: money(c.currentMinor) });
        // The list behind it is the whole month's: only offered when that is the amount shown.
        const same = d.categories.some((x) => x.categoryId === c.categoryId && x.actualMinor === c.currentMinor);
        return (
          <Pressable
            key={c.categoryId}
            accessible
            accessibilityRole={same ? 'button' : undefined}
            accessibilityLabel={`${text}, ${amounts}`}
            disabled={!same}
            onPress={() => openFigure({ type: 'category', kind: 'category', categoryId: c.categoryId, side: 'actual' })}
            style={({ pressed }) => [styles.change, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name={up ? 'chevU' : 'chevD'} size={18} themeColor="textSecondary" />
            <View style={styles.flex}>
              <ThemedText>{text}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {amounts}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  change: { minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
