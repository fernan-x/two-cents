import type { DashboardAlert } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/form';
import type { IconName } from '@/components/icon';
import { Card, ListRow, SectionHeader, type Tone } from '@/components/ui';
import { formatDay } from '@/features/budgets/format';
import { formatPermille } from '@/features/tracking/tracking-cards';

import { useDash } from './context';

const SHOWN = 3;

/** What needs attention, most important first; nothing at all when nothing does (spec 005 FR-014). */
export function AlertsSection() {
  const { t, i18n } = useTranslation();
  const { d, nameOf, lineName, money, toMonth, toFigure, householdTitle } = useDash();
  const [all, setAll] = useState(false);
  if (d.alerts.length === 0) return null;

  const describe = (a: DashboardAlert): { icon: IconName; tone: Tone; title: string; detail?: string; to: string } => {
    const amount = money(a.amountMinor);
    switch (a.type) {
      case 'negative_plan':
        return { icon: 'alert', tone: 'danger', title: t('dashboard.alerts.negative_plan', { name: nameOf(a.membershipId), amount }), to: toMonth() };
      case 'envelope_over':
        return { icon: 'alert', tone: 'danger', title: t('dashboard.alerts.envelope_over', { label: lineName(a.lineId), amount }), to: toMonth(`/envelope/${a.lineId}`) };
      case 'payment_missing':
        return {
          icon: 'clock',
          tone: 'warning',
          title: t('dashboard.alerts.payment_missing', { label: lineName(a.lineId), date: formatDay(a.expectedOn, i18n.language) }),
          detail: t('dashboard.alerts.payment_missing_detail', { amount }),
          to: toMonth('/tracking'),
        };
      case 'unplanned_high':
        return {
          icon: 'zap',
          tone: 'warning',
          title: t('dashboard.alerts.unplanned_high', { amount, percent: formatPermille(a.permille, i18n.language) }),
          to: toFigure({ type: 'unplanned' }),
        };
      case 'envelope_warning':
        return {
          icon: 'alert',
          tone: 'warning',
          title: t('dashboard.alerts.envelope_warning', { label: lineName(a.lineId), percent: formatPermille(a.permille, i18n.language) }),
          to: toMonth(`/envelope/${a.lineId}`),
        };
      case 'balance':
        return { icon: 'switch', tone: 'info', title: t('dashboard.alerts.balance', { from: nameOf(a.from), to: nameOf(a.to), amount }), to: toMonth('/tracking') };
    }
  };

  const others = d.alerts.length - SHOWN;
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={householdTitle(t('dashboard.alerts.title'))} />
      <Card className="gap-0">
        {(all ? d.alerts : d.alerts.slice(0, SHOWN)).map((a, i) => (
          <ListRow key={i} {...describe(a)} divider={i > 0} />
        ))}
        {others > 0 ? (
          <Button variant="link" aria-expanded={all} label={all ? t('dashboard.alerts.less') : t('dashboard.alerts.more', { count: others })} onClick={() => setAll(!all)} />
        ) : null}
      </Card>
    </section>
  );
}
