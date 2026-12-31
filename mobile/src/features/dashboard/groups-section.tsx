import type { DashboardCategory } from '@two-cents/shared/contracts';
import type { Figure as FigureId } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { largest, PairedBars, ratio } from '@/components/charts/paired-bars';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionHeader } from '@/components/ui';
import { Spacing } from '@/constants/theme';

import { type Names, useDash } from './context';
import { Figure } from './figure';

export function categoryTitle(t: ReturnType<typeof useTranslation>['t'], names: Pick<Names, 'categoryName'>, c: Pick<DashboardCategory, 'kind' | 'categoryId'>) {
  if (c.kind === 'category' && c.categoryId) return names.categoryName(c.categoryId);
  if (c.kind === 'unassigned') return t('tracking.unassigned');
  if (c.kind === 'private') return t('tracking.private');
  return t('dashboard.groups.uncategorized');
}

interface Row {
  key: string;
  title: string;
  planned: string;
  actual: string;
  notTracked: number;
  figure: (side: 'planned' | 'actual') => FigureId;
}

function Comparison({ rows }: { rows: Row[] }) {
  const { t } = useTranslation();
  const max = largest(rows.flatMap((r) => [r.planned, r.actual]));
  return (
    <Card>
      <ThemedText type="small" themeColor="textSecondary">
        {t('dashboard.groups.legend')}
      </ThemedText>
      {rows.map((r) => (
        <View key={r.key} style={styles.row}>
          <ThemedText type="smallBold">{r.title}</ThemedText>
          <PairedBars planned={ratio(r.planned, max)} actual={ratio(r.actual, max)} over={BigInt(r.actual) > BigInt(r.planned)} />
          <View style={styles.pair}>
            <Figure layout="tile" figure={r.figure('planned')} label={t('tracking.screen.planned')} spokenLabel={t('dashboard.figures.planned_of', { name: r.title })} minor={r.planned} />
            <Figure layout="tile" figure={r.figure('actual')} label={t('tracking.screen.actual')} spokenLabel={t('dashboard.figures.actual_of', { name: r.title })} minor={r.actual} />
          </View>
          {r.notTracked > 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t('tracking.screen.notTrackedCount', { count: r.notTracked })}
            </ThemedText>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

/** Planned vs actual, by group then by category (FR-019). */
export function GroupsSection() {
  const { t } = useTranslation();
  const dash = useDash();
  const { d, householdTitle } = dash;
  const shown = (planned: string, actual: string) => planned !== '0' || actual !== '0';
  const groups = d.groups.filter((g) => shown(g.totals.plannedAll, g.totals.actual));
  const categories = d.categories.filter((c) => shown(c.plannedMinor, c.actualMinor));
  if (groups.length === 0 && categories.length === 0) return null;
  return (
    <>
      <SectionHeader title={householdTitle(t('dashboard.groups.title'))} />
      <Comparison
        rows={groups.map((g) => ({
          key: g.group,
          title: t(`tracking.screen.groups.${g.group}`),
          planned: g.totals.plannedAll,
          actual: g.totals.actual,
          notTracked: g.totals.notTrackedCount,
          figure: (side) => ({ type: 'group', group: g.group, side }),
        }))}
      />
      <SectionHeader title={householdTitle(t('dashboard.groups.categories'))} />
      <Comparison
        rows={categories.map((c) => ({
          key: `${c.kind}:${c.categoryId ?? ''}`,
          title: categoryTitle(t, dash, c),
          planned: c.plannedMinor,
          actual: c.actualMinor,
          notTracked: c.notTrackedCount,
          figure: (side) => ({ type: 'category', kind: c.kind, categoryId: c.categoryId, side }),
        }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.one },
  pair: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
});
