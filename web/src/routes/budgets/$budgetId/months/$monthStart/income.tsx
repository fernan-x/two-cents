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
import { memberName } from '@/features/planning/plan-sections';
import { useMonth } from '@/features/planning/use-month';
import { cn } from '@/lib/cn';

/**
 * The month's incomes (US1, FR-009, FR-010): members edit their own (salary, meal vouchers, bonus…)
 * and whether each counts toward the household; everyone else's are shown read-only.
 */
export default function MonthIncome() {
  const { t } = useTranslation();
  const { budgetId, monthStart } = useParams() as { budgetId: string; monthStart: string };
  const month = useMonth(budgetId, monthStart);
  const data = month.data;
  const me = data?.members.find((m) => m.isMe);
  const mine = data?.incomes.filter((i) => i.membershipId === me?.membershipId) ?? [];
  // Contributing members only; nothing is writable in a closed month (FR-036).
  const canWrite = !!me && !!data?.can.editShared;

  return (
    <FormScreen title={t('planning.income.title')} subtitle={t('planning.income.visibility')} back={`/budgets/${budgetId}/months/${monthStart}`}>
      <OfflineBanner />
      {!data ? month.error ? <ErrorBanner message={errorMessage(t, month.error)} /> : <Loading /> : null}
      {canWrite && mine.some((i) => i.toConfirm) ? <ConfirmIncomes budgetId={budgetId} monthStart={monthStart} /> : null}
      {data && me ? (
        <>
          <SectionHeader title={t('planning.income.mine')} />
          {mine.map((income) => (
            <IncomeEditor key={income.id} budgetId={budgetId} monthStart={monthStart} currency={data.currency} income={income} />
          ))}
          {canWrite ? <IncomeEditor budgetId={budgetId} monthStart={monthStart} currency={data.currency} /> : null}
        </>
      ) : null}
      {data?.members
        .filter((m) => !m.isMe)
        .map((m) => (
          <section key={m.membershipId} className="flex flex-col gap-2">
            <SectionHeader title={t('planning.income.others', { name: memberName(t, data, m.membershipId) })} />
            <Card className="gap-0 py-2">
              {data.incomes
                .filter((i) => i.membershipId === m.membershipId)
                .map((i, index) => (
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
          </section>
        ))}
    </FormScreen>
  );
}
