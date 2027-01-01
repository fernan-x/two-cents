import { useTranslation } from 'react-i18next';

import { LabelledProgress } from '@/components/charts/progress-bar';
import { Text } from '@/components/text';
import { Card, SectionHeader } from '@/components/ui';
import { formatPermille } from '@/features/tracking/tracking-cards';

import { useDash } from './context';
import { EmptySection } from './empty-section';
import { Figure } from './figure';
import { TxnRow } from './txn-row';

/** How much of the spending was not in the plan, and on what (spec 005 FR-020). */
export function UnplannedSection() {
  const { t, i18n } = useTranslation();
  const { d, householdTitle } = useDash();
  const { amountMinor, permille, top } = d.unplanned;
  // Without any transaction, the recent section already says how to record one.
  if (permille === null) return null;
  const percent = formatPermille(permille, i18n.language);
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={householdTitle(t('dashboard.unplanned.title'))} />
      {amountMinor === '0' ? (
        <EmptySection text={t('dashboard.empty.unplanned')} />
      ) : (
        <Card>
          <LabelledProgress title={t('dashboard.figures.unplanned')} permille={permille} percent={percent} detail={t('dashboard.unplanned.share', { percent })} tone="warning" />
          <Figure figure={{ type: 'unplanned' }} label={t('dashboard.figures.unplanned')} minor={amountMinor} />
          {top.length ? (
            <Text as="h3" type="smallBold">
              {t('dashboard.unplanned.top')}
            </Text>
          ) : null}
          {top.map((x) => (
            <TxnRow key={x.id} txn={x} />
          ))}
        </Card>
      )}
    </section>
  );
}
