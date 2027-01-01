import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';
import { Card, SectionHeader } from '@/components/ui';
import { formatPermille } from '@/features/tracking/tracking-cards';

import { useDash } from './context';
import { EmptySection } from './empty-section';
import { Figure, TILES } from './figure';

/** Planned and saved so far, for the household and each member (spec 005 FR-021). */
export function SavingsSection() {
  const { t, i18n } = useTranslation();
  const { d, who, nameOf, toMonth, canWrite } = useDash();
  const h = d.household;
  const title = t('dashboard.savings.title');
  if (h.plannedSavingsMinor === '0' && h.savedMinor === '0') {
    if (!canWrite || d.status === 'closed') return null;
    return (
      <section className="flex flex-col gap-2">
        <SectionHeader title={title} />
        <EmptySection text={t('dashboard.empty.savings')} action={t('dashboard.empty.savingsAction')} to={toMonth()} />
      </section>
    );
  }
  const percent = (p: number | null) => (p === null ? '–' : formatPermille(p, i18n.language));
  const members = who === null ? d.members : d.members.filter((m) => m.membershipId === who);
  const notTracked = who === null ? h.savingsNotTrackedCount : members.reduce((n, m) => n + m.savingsNotTrackedCount, 0);
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={title} />
      <Card>
        {who === null ? (
          <>
            {h.savedPermille !== null || h.plannedSavingsPermille !== null ? (
              <p className="flex flex-col">
                <Text type="small" color="muted">
                  {t('dashboard.savings.rate')}
                </Text>
                <Text type="smallBold">
                  {t(d.status === 'closed' ? 'dashboard.savings.rateValueFinal' : 'dashboard.savings.rateValue', {
                    saved: percent(h.savedPermille),
                    planned: percent(h.plannedSavingsPermille),
                  })}
                </Text>
              </p>
            ) : null}
            <Savings membershipId={null} name={t('dashboard.figures.household')} planned={h.plannedSavingsMinor} saved={h.savedMinor} />
          </>
        ) : null}
        {members.map((m) => (
          <Savings key={m.membershipId} membershipId={m.membershipId} name={nameOf(m.membershipId)} planned={m.plannedSavingsMinor} saved={m.savedMinor} />
        ))}
        {notTracked > 0 ? (
          <Text as="p" type="small" color="muted">
            {t('dashboard.savings.notTracked', { count: notTracked })}
          </Text>
        ) : null}
      </Card>
    </section>
  );
}

function Savings({ membershipId, name, planned, saved }: { membershipId: string | null; name: string; planned: string; saved: string }) {
  const { t } = useTranslation();
  return (
    <div>
      <Text as="h3" type="smallBold">
        {name}
      </Text>
      <div className={TILES}>
        <Figure layout="tile" figure={{ type: 'savings', side: 'planned', membershipId }} label={t('dashboard.figures.savings_planned')} name={name} minor={planned} />
        <Figure layout="tile" figure={{ type: 'savings', side: 'saved', membershipId }} label={t('dashboard.figures.savings_saved')} name={name} minor={saved} />
      </div>
    </div>
  );
}
