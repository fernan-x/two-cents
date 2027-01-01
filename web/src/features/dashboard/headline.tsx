import type { DashboardMember } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { OverrunBadge } from '@/features/planning/overrun-badge';

import { useDash } from './context';
import { Figure, TILES } from './figure';
import { TransferRow } from './transfer-row';

/** The household's five numbers (spec 005 FR-007). */
function Household() {
  const { t } = useTranslation();
  const { d, money } = useDash();
  const h = d.household;
  return (
    <Card>
      <Text as="h2" className="font-semibold">
        {t('dashboard.figures.household')}
      </Text>
      <div className={TILES}>
        <Figure layout="tile" figure={{ type: 'income' }} label={t('dashboard.figures.income')} minor={h.countedIncomeMinor} />
        <Figure layout="tile" figure={{ type: 'planned' }} label={t('dashboard.figures.planned')} minor={h.plannedMinor} />
        <Figure layout="tile" figure={{ type: 'spent' }} label={t('dashboard.figures.spent')} minor={h.spentMinor} />
        <Figure
          layout="tile"
          figure={{ type: 'left_over' }}
          label={t(d.status === 'closed' ? 'dashboard.figures.left_over_final' : 'dashboard.figures.left_over')}
          minor={h.leftOverMinor}
        />
        {h.otherIncomeMinor !== '0' ? (
          <Figure layout="tile" figure={{ type: 'other_income' }} label={t('dashboard.figures.other_income')} minor={h.otherIncomeMinor} />
        ) : null}
      </div>
      {h.savedMinor !== '0' ? (
        <Text as="p" type="small" color="muted">
          {t('dashboard.figures.spent')} : {t('dashboard.figures.ofWhichSaved', { amount: money(h.savedMinor) })}
        </Text>
      ) : null}
      {h.notTrackedCount > 0 ? (
        <Text as="p" type="small" color="muted">
          {t('tracking.screen.notTrackedCount', { count: h.notTrackedCount })}
        </Text>
      ) : null}
    </Card>
  );
}

/** One member: what's left first, it is the number people open the app for (spec 005 FR-009). */
function Member({ member }: { member: DashboardMember }) {
  const { t } = useTranslation();
  const { nameOf } = useDash();
  const { membershipId } = member;
  const name = nameOf(membershipId);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text as="h2" className="font-semibold">
          {name}
        </Text>
        {member.overrun ? <OverrunBadge /> : null}
      </div>
      <Figure big figure={{ type: 'whats_left', membershipId }} label={t('dashboard.figures.whats_left')} name={name} minor={member.whatsLeftMinor} />
      <TransferRow member={member} />
      <Figure figure={{ type: 'personal_spent', membershipId }} label={t('dashboard.figures.personal_spent')} name={name} minor={member.personalSpentMinor} />
    </Card>
  );
}

/** Full width on a large screen: the household and each member side by side. */
export function Headline() {
  const { d, who } = useDash();
  const members = who === null ? d.members : d.members.filter((m) => m.membershipId === who);
  return (
    <div className="grid grid-cols-1 items-start gap-4 desktop:grid-cols-[repeat(auto-fit,minmax(19rem,1fr))]">
      {who === null ? <Household /> : null}
      {members.map((m) => (
        <Member key={m.membershipId} member={m} />
      ))}
    </div>
  );
}
