import type { DashboardCategory } from '@two-cents/shared/contracts';
import type { Figure as FigureId } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';

import { largest, PairedBars, ratio } from '@/components/charts/paired-bars';
import { Text } from '@/components/text';
import { Card, SectionHeader } from '@/components/ui';

import { type Names, useDash } from './context';
import { Figure, TILES } from './figure';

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

function Comparison({ title, rows }: { title: string; rows: Row[] }) {
  const { t } = useTranslation();
  const max = largest(rows.flatMap((r) => [r.planned, r.actual]));
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={title} />
      <Card>
        <Text as="p" type="small" color="muted">
          {t('dashboard.groups.legend')}
        </Text>
        {rows.map((r) => (
          <div key={r.key} className="flex flex-col gap-1">
            <Text as="h3" type="smallBold">
              {r.title}
            </Text>
            <PairedBars planned={ratio(r.planned, max)} actual={ratio(r.actual, max)} over={BigInt(r.actual) > BigInt(r.planned)} />
            <div className={TILES}>
              <Figure layout="tile" figure={r.figure('planned')} label={t('tracking.screen.planned')} spokenLabel={t('dashboard.figures.planned_of', { name: r.title })} minor={r.planned} />
              <Figure layout="tile" figure={r.figure('actual')} label={t('tracking.screen.actual')} spokenLabel={t('dashboard.figures.actual_of', { name: r.title })} minor={r.actual} />
            </div>
            {r.notTracked > 0 ? (
              <Text type="small" color="muted">
                {t('tracking.screen.notTrackedCount', { count: r.notTracked })}
              </Text>
            ) : null}
          </div>
        ))}
      </Card>
    </section>
  );
}

/** Planned vs actual, by group then by category (spec 005 FR-019). */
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
      <Comparison
        title={householdTitle(t('dashboard.groups.title'))}
        rows={groups.map((g) => ({
          key: g.group,
          title: t(`tracking.screen.groups.${g.group}`),
          planned: g.totals.plannedAll,
          actual: g.totals.actual,
          notTracked: g.totals.notTrackedCount,
          figure: (side) => ({ type: 'group', group: g.group, side }),
        }))}
      />
      <Comparison
        title={householdTitle(t('dashboard.groups.categories'))}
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
