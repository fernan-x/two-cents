import type { MonthStatus } from '@two-cents/shared/contracts';
import type { SharedSummary } from '@two-cents/shared/domain';
import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { ProgressBar } from '@/components/ui';
import { formatDate, formatMinor } from '@/features/budgets/format';
import { monthTitle } from '@/features/planning/month-label';
import { formatPermille } from '@/features/tracking/tracking-cards';

/**
 * The picture that is shared, exactly as previewed (spec 005 FR-027). It only receives the output of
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
}: {
  ref?: Ref<HTMLDivElement>;
  summary: SharedSummary;
  period: { start: string; end: string };
  status: MonthStatus;
  today: string;
  currency: string;
  nameOf: (membershipId: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const money = (v: bigint) => formatMinor(v.toString(), currency, i18n.language);
  const spentOf = (spent: bigint, planned: bigint) => t('dashboard.share.spentOf', { spent: money(spent), planned: money(planned) });
  const { household: h, members } = summary.figures;
  const closed = status === 'closed';
  return (
    <div ref={ref} data-testid="summary" className="flex flex-col gap-4 bg-background p-4">
      <div className="flex flex-col">
        <Text as="h2" className="text-2xl/[1.875rem] font-bold">
          {monthTitle(period, i18n.language)}
        </Text>
        <Text type="small" color="muted">
          {t(`planning.status.${status}`)}
        </Text>
        <Text type="small" color="muted">
          {closed ? t('dashboard.days.final') : t('dashboard.share.provisional', { date: formatDate(`${today}T12:00:00Z`, i18n.language) })}
        </Text>
      </div>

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
            <div key={e.lineId} className="flex flex-col gap-1">
              <Line label={e.label} value={spentOf(e.spent, e.planned)} alert={e.level === 'over' ? t('dashboard.envelopes.over', { amount: money(e.over) }) : undefined} />
              <ProgressBar value={e.progressPermille / 1000} tone={e.level === 'over' ? 'danger' : e.level === 'warning' ? 'warning' : 'success'} />
            </div>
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
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-md bg-background-element p-4">
      <Text as="h3" className="text-base/[1.375rem] font-semibold">
        {title}
      </Text>
      {children}
    </section>
  );
}

/** The text of the picture is real text here, so a screen reader reads the preview in full. */
function Line({ label, value, alert }: { label: string; value: string; alert?: string }) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap justify-between gap-x-2">
        <Text type="small">{label}</Text>
        <Text type="smallBold" className="tabular-nums">
          {value}
        </Text>
      </div>
      {alert ? (
        <span className="flex items-center gap-1">
          <Icon name="alert" size={14} className="text-danger-text" />
          <Text type="small">{alert}</Text>
        </span>
      ) : null}
    </div>
  );
}
