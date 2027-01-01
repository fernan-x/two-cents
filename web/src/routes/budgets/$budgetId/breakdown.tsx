import type { BreakdownRow } from '@two-cents/shared/domain';
import { figureBreakdown } from '@two-cents/shared/domain';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { Amount } from '@/components/amount';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { formatDay } from '@/features/budgets/format';
import { useNames } from '@/features/dashboard/context';
import { figureTitle, parseFigure } from '@/features/dashboard/figure-title';
import { dashboardInput } from '@/features/dashboard/local-dashboard';
import { useClosePanel, useDashboardOutlet } from '@/features/dashboard/panel';
import { EmptyNote } from '@/features/mascot/empty-note';
import { ResponsivePanel } from '@/layout/responsive-panel';

/** What a number is made of (spec 005 US5, FR-011): the rows add up to it, from data already in the browser. */
export default function BreakdownPanel() {
  const { t, i18n } = useTranslation();
  const close = useClosePanel();
  const raw = useSearchParams()[0].get('figure');
  const { budgetId, monthStart, dashboard } = useDashboardOutlet();
  const { data, month, rows, today } = dashboard;
  const names = useNames(budgetId, month);
  const figure = useMemo(() => parseFigure(raw ?? undefined), [raw]);
  const breakdown = useMemo(
    () => (figure && month && data?.state === 'ready' ? figureBreakdown(figure, dashboardInput(month, rows, data, today)) : null),
    [figure, month, rows, data, today],
  );

  if (!figure || !breakdown || !month)
    return (
      <ResponsivePanel open onClose={close} title={t('dashboard.breakdown.title')} desktop="side">
        {/* Opened directly: the figures are on their way. */}
        {figure && dashboard.isPending ? <Loading /> : <Text color="muted">{t('dashboard.breakdown.unavailable')}</Text>}
      </ResponsivePanel>
    );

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

  const row = 'flex min-h-11 flex-wrap items-center justify-between gap-x-2 rounded-sm py-1';
  return (
    <ResponsivePanel open onClose={close} title={figureTitle(t, figure, names, month.month.status === 'closed')} desktop="side">
      <div data-testid="breakdown-total" className={row}>
        <Text type="smallBold">{t('dashboard.breakdown.total')}</Text>
        <Amount minor={breakdown.total.toString()} currency={month.currency} className="text-[1.375rem]/[1.875rem] font-bold" />
      </div>
      {breakdown.rows.length === 0 ? <EmptyNote budgetId={budgetId} text={t('dashboard.breakdown.empty')} /> : null}
      {breakdown.rows.length ? (
        <Card className="gap-0">
          <ul>
            {breakdown.rows.map((r, i) => {
              const { label, detail, path } = describe(r);
              const content = (
                <>
                  <span className="flex min-w-24 flex-1 flex-col">
                    <Text className="line-clamp-2">{label}</Text>
                    {detail ? (
                      <Text type="small" color="muted">
                        {detail}
                      </Text>
                    ) : null}
                  </span>
                  <Amount minor={r.amount.toString()} currency={month.currency} type="smallBold" />
                </>
              );
              return (
                <li key={`${r.kind}:${r.id}:${i}`}>
                  {path ? (
                    // Takes the panel's place in the history, so Back returns to the dashboard.
                    <Link to={`/budgets/${budgetId}${path}`} replace className={`${row} hover:bg-background-selected`}>
                      {content}
                    </Link>
                  ) : (
                    <div className={row}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
    </ResponsivePanel>
  );
}
