import type { TrendsView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { MonthBars } from '@/components/charts/month-bars';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card, SectionHeader } from '@/components/ui';
import { monthTitle } from '@/features/planning/month-label';
import { formatPermille } from '@/features/tracking/tracking-cards';

import { useDash } from './context';
import { EmptySection } from './empty-section';
import { PanelLink } from './panel';
import { useTrends } from './use-dashboard';

/** Up to six months ending with the one shown (spec 005 FR-024). Absent until loaded: nothing above moves. */
export function TrendsSection() {
  const { t, i18n } = useTranslation();
  const { budgetId, d, money, householdTitle } = useDash();
  const trends = useTrends(budgetId, d.monthStart, true).data;
  if (!trends) return null;
  const title = householdTitle(t('dashboard.trends.title'));
  if (trends.months.length < 2)
    return (
      <section className="flex flex-col gap-2">
        <SectionHeader title={title} />
        <EmptySection text={t('dashboard.empty.trends')} />
      </section>
    );
  const base = (m: TrendsView['months'][number]) => ({
    key: m.monthStart,
    label: monthTitle({ start: m.monthStart, end: m.monthEnd }, i18n.language),
    to: `/budgets/${budgetId}?month=${m.monthStart}`,
  });
  const chart = (value: 'countedIncomeMinor' | 'savedMinor') =>
    trends.months.map((m) => {
      const amount = money(m[value]);
      return { ...base(m), value: m[value], text: amount, accessibilityLabel: t('dashboard.trends.monthValue', { month: base(m).label, amount }) };
    });
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={title} />
      <Card>
        <Text as="h3" type="smallBold">
          {t('dashboard.trends.spent')}
        </Text>
        <Text as="p" type="small" color="muted">
          {t('dashboard.groups.legend')}
        </Text>
        <MonthBars
          rows={trends.months.map((m) => {
            const [spent, planned] = [money(m.spentMinor), money(m.plannedMinor)];
            return {
              ...base(m),
              value: m.spentMinor,
              planned: m.plannedMinor,
              text: t('dashboard.share.spentOf', { spent, planned }),
              accessibilityLabel: t('dashboard.trends.monthSpent', { month: base(m).label, spent, planned }),
            };
          })}
        />
      </Card>
      <Card>
        <Text as="h3" type="smallBold">
          {t('dashboard.trends.income')}
        </Text>
        <MonthBars rows={chart('countedIncomeMinor')} />
      </Card>
      <Card>
        <Text as="h3" type="smallBold">
          {t('dashboard.trends.saved')}
        </Text>
        <MonthBars rows={chart('savedMinor')} />
      </Card>
      <Changes trends={trends} />
    </section>
  );
}

function Changes({ trends }: { trends: TrendsView }) {
  const { t, i18n } = useTranslation();
  const { d, money, categoryName, toFigure } = useDash();
  if (trends.changes.length === 0) return null;
  return (
    <Card>
      <Text as="h3" type="smallBold">
        {t('dashboard.trends.changes')}
      </Text>
      <Text as="p" type="small" color="muted">
        {trends.comparedDays === null ? t('dashboard.trends.comparedFull') : t('dashboard.trends.compared', { count: trends.comparedDays })}
      </Text>
      {trends.changes.map((c) => {
        const name = categoryName(c.categoryId);
        const up = BigInt(c.currentMinor) >= BigInt(c.previousMinor);
        const percent = c.permille === null ? null : `${c.permille > 0 ? '+' : ''}${formatPermille(c.permille, i18n.language)}`;
        const text = percent === null ? t('dashboard.trends.new', { name }) : t('dashboard.trends.change', { name, percent });
        const amounts = t('dashboard.trends.amounts', { previous: money(c.previousMinor), current: money(c.currentMinor) });
        // The list behind it is the whole month's: only offered when that is the amount shown.
        const same = d.categories.some((x) => x.categoryId === c.categoryId && x.actualMinor === c.currentMinor);
        const content = (
          <>
            <Icon name={up ? 'chevU' : 'chevD'} size={18} className="text-muted-text" />
            <span className="flex min-w-0 flex-1 flex-col">
              <Text>{text}</Text>
              <Text type="small" color="muted" className="tabular-nums">
                {amounts}
              </Text>
            </span>
          </>
        );
        const className = 'flex min-h-11 items-center gap-2 rounded-sm';
        return same ? (
          <PanelLink key={c.categoryId} to={toFigure({ type: 'category', kind: 'category', categoryId: c.categoryId, side: 'actual' })} className={`${className} hover:bg-background-selected`}>
            {content}
          </PanelLink>
        ) : (
          <div key={c.categoryId} className={className}>
            {content}
          </div>
        );
      })}
    </Card>
  );
}
