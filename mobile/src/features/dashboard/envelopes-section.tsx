import { useTranslation } from 'react-i18next';

import { LabelledProgress } from '@/components/charts/progress-bar';
import { Card, SectionHeader } from '@/components/ui';
import { formatPermille, StateBadge } from '@/features/tracking/tracking-cards';

import { useDash } from './context';
import { EmptySection } from './empty-section';

/** One bar per envelope, each opening its transactions (FR-018). */
export function EnvelopesSection() {
  const { t, i18n } = useTranslation();
  const { d, money, openMonth, householdTitle, canWrite } = useDash();
  const title = householdTitle(t('dashboard.envelopes.title'));
  if (d.envelopes.length === 0) {
    // Only worth explaining to someone who can add one.
    if (!canWrite || d.status === 'closed') return null;
    return (
      <>
        <SectionHeader title={title} />
        <EmptySection text={t('dashboard.empty.envelopes')} action={t('dashboard.empty.savingsAction')} onAction={() => openMonth()} />
      </>
    );
  }
  return (
    <>
      <SectionHeader title={title} />
      <Card>
        {d.envelopes.map((e) => {
          const over = e.level === 'over' ? t('dashboard.envelopes.over', { amount: money(e.over) }) : null;
          const warning = e.level === 'warning' ? t('dashboard.envelopes.warning') : null;
          const remaining = t('tracking.screen.remaining', { amount: money(e.remaining) });
          return (
            <LabelledProgress
              key={e.lineId}
              title={e.label}
              permille={e.progressPermille}
              percent={formatPermille(e.progressPermille, i18n.language)}
              detail={t('tracking.screen.spentOf', { spent: money(e.spent), planned: money(e.plannedMinor) })}
              end={remaining}
              state={over ?? (warning ? `${warning}, ${remaining}` : undefined)}
              tone={over ? 'danger' : warning ? 'warning' : 'success'}
              badge={
                over ? (
                  <StateBadge icon="alert" tone="danger" label={over} />
                ) : warning ? (
                  <StateBadge icon="alert" tone="warning" label={`${warning} · ${remaining}`} />
                ) : undefined
              }
              onPress={() => openMonth(`/envelope/${e.lineId}`)}
            />
          );
        })}
      </Card>
    </>
  );
}
