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

/** What needs attention, most important first; nothing at all when nothing does (FR-014). */
export function AlertsSection() {
  const { t, i18n } = useTranslation();
  const { d, nameOf, lineName, money, openMonth, openFigure, householdTitle } = useDash();
  const [all, setAll] = useState(false);
  if (d.alerts.length === 0) return null;

  const describe = (a: DashboardAlert): { icon: IconName; tone: Tone; title: string; detail?: string; open: () => void } => {
    const amount = money(a.amountMinor);
    switch (a.type) {
      case 'negative_plan':
        return { icon: 'alert', tone: 'danger', title: t('dashboard.alerts.negative_plan', { name: nameOf(a.membershipId), amount }), open: () => openMonth() };
      case 'envelope_over':
        return {
          icon: 'alert',
          tone: 'danger',
          title: t('dashboard.alerts.envelope_over', { label: lineName(a.lineId), amount }),
          open: () => openMonth(`/envelope/${a.lineId}`),
        };
      case 'payment_missing':
        return {
          icon: 'clock',
          tone: 'warning',
          title: t('dashboard.alerts.payment_missing', { label: lineName(a.lineId), date: formatDay(a.expectedOn, i18n.language) }),
          detail: t('dashboard.alerts.payment_missing_detail', { amount }),
          open: () => openMonth('/tracking'),
        };
      case 'unplanned_high':
        return {
          icon: 'zap',
          tone: 'warning',
          title: t('dashboard.alerts.unplanned_high', { amount, percent: formatPermille(a.permille, i18n.language) }),
          open: () => openFigure({ type: 'unplanned' }),
        };
      case 'envelope_warning':
        return {
          icon: 'alert',
          tone: 'warning',
          title: t('dashboard.alerts.envelope_warning', { label: lineName(a.lineId), percent: formatPermille(a.permille, i18n.language) }),
          open: () => openMonth(`/envelope/${a.lineId}`),
        };
      case 'balance':
        return {
          icon: 'switch',
          tone: 'info',
          title: t('dashboard.alerts.balance', { from: nameOf(a.from), to: nameOf(a.to), amount }),
          open: () => openMonth('/tracking'),
        };
    }
  };

  const others = d.alerts.length - SHOWN;
  return (
    <>
      <SectionHeader title={householdTitle(t('dashboard.alerts.title'))} />
      <Card style={{ gap: 0 }}>
        {(all ? d.alerts : d.alerts.slice(0, SHOWN)).map((a, i) => {
          const { icon, tone, title, detail, open } = describe(a);
          return <ListRow key={i} icon={icon} tone={tone} title={title} detail={detail} onPress={open} divider={i > 0} />;
        })}
        {others > 0 ? (
          <Button
            variant="link"
            label={all ? t('dashboard.alerts.less') : t('dashboard.alerts.more', { count: others })}
            onPress={() => setAll(!all)}
          />
        ) : null}
      </Card>
    </>
  );
}
