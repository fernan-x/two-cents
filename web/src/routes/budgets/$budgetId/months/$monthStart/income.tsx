import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Amount } from '@/components/amount';
import { ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card, SectionHeader } from '@/components/ui';
import { ConfirmIncomes } from '@/features/planning/confirm-incomes';
import { IncomeEditor } from '@/features/planning/income-editor';
import { OfflineBanner } from '@/features/planning/offline-banner';
import { memberName, otherName } from '@/features/planning/plan-sections';
import { useMonth } from '@/features/planning/use-month';
import { cn } from '@/lib/cn';

/**
 * The month's incomes, by person, mine first (US1, FR-009; spec 008 US1): every editor changes
 * everyone's (salary, meal vouchers, bonus…) and whether each counts toward the household.
 */
export default function MonthIncome() {
  const { t } = useTranslation();
  const { budgetId, monthStart } = useParams() as { budgetId: string; monthStart: string };
  const month = useMonth(budgetId, monthStart);
  const data = month.data;
  const people = [...(data?.members ?? [])].sort((a, b) => Number(b.isMe) - Number(a.isMe));

  return (
    <FormScreen title={t('planning.income.title')} subtitle={t('planning.income.visibility')} back={`/budgets/${budgetId}/months/${monthStart}`}>
      <OfflineBanner />
      {!data ? month.error ? <ErrorBanner message={errorMessage(t, month.error)} /> : <Loading /> : null}
      {data
        ? people.map((m) => {
            const name = otherName(t, data, m.membershipId);
            const title = name ? t('planning.income.others', { name: memberName(t, data, m.membershipId) }) : t('planning.income.mine');
            const incomes = data.incomes.filter((i) => i.membershipId === m.membershipId);
            // Nothing is writable in a closed month (FR-036), nor for someone who left.
            const canWrite = data.can.editShared && !m.formerMember;
            const shown = incomes.filter((i) => !i.editable);
            const person = { budgetId, monthStart, currency: data.currency, owner: m.membershipId, name };
            return (
              <section key={m.membershipId} aria-label={title} className="flex flex-col gap-4">
                <SectionHeader title={title} />
                {canWrite && incomes.some((i) => i.toConfirm) ? <ConfirmIncomes budgetId={budgetId} monthStart={monthStart} membershipId={m.membershipId} name={name} /> : null}
                {incomes
                  .filter((i) => i.editable)
                  .map((income) => (
                    <IncomeEditor key={income.id} {...person} income={income} />
                  ))}
                {shown.length ? (
                  <Card className="gap-0 py-2">
                    {shown.map((i, index) => (
                      <div key={i.id} className={cn('flex min-h-11 items-center gap-2 py-2', index > 0 && 'border-t')}>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <Text type="row">{i.label ?? t('planning.defaultIncome')}</Text>
                          {!i.countsTowardHousehold ? (
                            <Text type="small" color="muted">
                              {t('planning.notCounted')}
                            </Text>
                          ) : null}
                        </span>
                        <Amount minor={i.amountMinor} currency={data.currency} type="row" />
                      </div>
                    ))}
                  </Card>
                ) : null}
                {canWrite ? <IncomeEditor {...person} /> : null}
              </section>
            );
          })
        : null}
    </FormScreen>
  );
}
