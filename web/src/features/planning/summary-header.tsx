import type { MemberSummaryView, MonthDetail, MonthSummaryView } from '@two-cents/shared/contracts';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Amount } from '@/components/amount';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';

import { OverrunBadge } from './overrun-badge';

type Member = MonthDetail['members'][number];

/** "14,1 %" from 141. */
export const formatRate = (permille: number, language: string): string =>
  new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(permille / 10);

/**
 * The month summary shown while editing (FR-031): for each member, what's left (with the overrun
 * badge when negative, FR-032) and the transfer to the joint account; details on demand.
 */
export function SummaryHeader({ members, summary, currency }: { members: readonly Member[]; summary: MonthSummaryView; currency: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const details = useId();
  const { household } = summary;
  return (
    <Card role="group" aria-label={t('planning.summary.title')}>
      <div id={details} className="flex flex-col gap-3">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-4">
          {members.map((m) => {
            const s = summary.members.find((x) => x.membershipId === m.membershipId);
            return s ? <MemberColumn key={m.membershipId} name={m.displayName ?? t('budgets.anonymousFormerMember')} s={s} currency={currency} open={open} /> : null;
          })}
        </div>
        {open ? (
          <div className="flex flex-col gap-0.5">
            <Text as="h2" type="smallBold">
              {t('planning.summary.household')}
            </Text>
            <Row label={t('planning.summary.income')} minor={household.countedIncomeMinor} currency={currency} />
            <Row label={t('planning.summary.planned')} minor={household.plannedMinor} currency={currency} />
            <Row label={t('planning.summary.whatsLeft')} minor={household.whatsLeftMinor} currency={currency} />
            <Row label={t('planning.summary.transfer')} minor={household.transferMinor} currency={currency} />
          </div>
        ) : null}
      </div>
      <button type="button" aria-expanded={open} aria-controls={details} onClick={() => setOpen((v) => !v)} className="flex min-h-11 items-center justify-center gap-1 rounded-sm text-primary-text hover:underline">
        <Text type="small" color="inherit">
          {t(open ? 'planning.summary.hideDetails' : 'planning.summary.showDetails')}
        </Text>
        <Icon name={open ? 'chevU' : 'chevD'} size={16} />
      </button>
    </Card>
  );
}

function MemberColumn({ name, s, currency, open }: { name: string; s: MemberSummaryView; currency: string; open: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <div role="group" aria-label={name} className="flex min-w-0 flex-col items-start gap-1">
      <Text type="smallBold" className="max-w-full truncate" aria-hidden>
        {name}
      </Text>
      <Text type="small" color="muted">
        {t('planning.summary.whatsLeft')}
      </Text>
      <Amount minor={s.whatsLeftMinor} currency={currency} className="text-[1.375rem]/7 font-bold" />
      {s.overrun ? <OverrunBadge /> : null}
      <Text type="small" color="muted">
        {t('planning.summary.transfer')}
      </Text>
      <Amount minor={s.transferMinor} currency={currency} type="smallBold" />
      {open ? (
        <div className="mt-1 flex w-full flex-col gap-0.5">
          <Row label={t('planning.summary.income')} minor={s.countedIncomeMinor} currency={currency} />
          <Row label={t('planning.groupsShort.personal')} minor={s.diMinor} currency={currency} />
          <Row label={t('planning.groupsShort.recurring_shared')} minor={s.dcrMinor} currency={currency} />
          <Row label={t('planning.groupsShort.one_off_shared')} minor={s.dceMinor} currency={currency} />
          <Row label={t('planning.summary.savings')} minor={s.savingsMinor} currency={currency} />
          {s.savingsRatePermille !== null ? (
            <Text type="small" color="muted">
              {t('planning.summary.savingsRate')} : {t('planning.summary.savingsRateValue', { value: formatRate(s.savingsRatePermille, i18n.language) })}
            </Text>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, minor, currency }: { label: string; minor: string; currency: string }) {
  return (
    <span className="flex flex-wrap justify-between gap-x-2">
      <Text type="small" color="muted">
        {label}
      </Text>
      <Amount minor={minor} currency={currency} type="small" />
    </span>
  );
}
