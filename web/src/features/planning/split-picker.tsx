import type { MonthDetail, SplitMode } from '@two-cents/shared/contracts';
import { countedIncomeOf } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';

import { Choices } from '@/features/budgets/components';

const MODES: SplitMode[] = ['custom', 'equal', 'proportional', 'one_payer'];

/** Household-counted income per member for this month (FR-022), from the detail. */
export function countedIncomes(detail: MonthDetail) {
  return detail.incomes.map((i) => ({ membershipId: i.membershipId, amount: BigInt(i.amountMinor), counts: i.countsTowardHousehold }));
}

/**
 * How a shared line is split (FR-017): custom amounts, equal, proportional to this month's counted
 * income (disabled with an explanation when there is none), or one member pays everything.
 */
export function SplitPicker({ detail, mode, payer, onChange }: { detail: MonthDetail; mode: SplitMode; payer: string | null; onChange: (mode: SplitMode, payer: string | null) => void }) {
  const { t } = useTranslation();
  const incomes = countedIncomes(detail);
  const counted = detail.members.map((m) => ({ m, v: countedIncomeOf(m.membershipId, incomes) }));
  const totalIncome = counted.reduce((s, x) => s + x.v, 0n);
  const name = (id: string) => detail.members.find((m) => m.membershipId === id)?.displayName ?? t('budgets.anonymousFormerMember');
  const percents =
    totalIncome > 0n
      ? counted.map(({ m, v }) => t('planning.split.percent', { name: name(m.membershipId), value: Number((v * 1000n + totalIncome / 2n) / totalIncome) / 10 })).join(' · ')
      : t('planning.split.proportionalDisabled');
  const label = (m: SplitMode) =>
    m === 'equal' ? t(detail.members.length === 2 ? 'planning.split.equal' : 'planning.split.equalN') : m === 'one_payer' ? t('planning.split.onePayer') : t(`planning.split.${m}`);
  const mine = detail.members.find((x) => x.isMe)?.membershipId ?? null;

  return (
    <div className="flex flex-col gap-2">
      <Choices
        showLabel
        label={t('planning.split.title')}
        value={mode}
        onChange={(m) => onChange(m, m === 'one_payer' ? (payer ?? mine) : null)}
        options={MODES.map((m) => ({
          value: m,
          label: label(m),
          detail: m === 'proportional' ? percents : undefined,
          disabled: m === 'proportional' && totalIncome === 0n && mode !== 'proportional',
        }))}
      />
      {mode === 'one_payer' ? (
        <Choices
          showLabel
          label={t('planning.split.payer')}
          value={payer}
          onChange={(id) => onChange('one_payer', id)}
          options={detail.members.map((m) => ({ value: m.membershipId, label: name(m.membershipId) }))}
        />
      ) : null}
    </div>
  );
}
