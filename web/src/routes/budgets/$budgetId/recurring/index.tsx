import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useMatch, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card, IconBubble } from '@/components/ui';
import { formatMinor } from '@/features/budgets/format';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { PanelLink } from '@/features/dashboard/panel';
import { EmptyNote } from '@/features/mascot/empty-note';
import { trackingApi } from '@/features/tracking/api';
import { trackingKeys } from '@/features/tracking/query-keys';
import { cn } from '@/lib/cn';

/** Recurring expenses (spec 004 US8): each rule with its next date; paused rules say so. One opens beside the list. */
export default function Recurring() {
  const { t, i18n } = useTranslation();
  const budgetId = useParams().budgetId!;
  const root = `/budgets/${budgetId}/recurring`;
  const editing = useMatch(`${root}/edit`) !== null;
  const open = new URLSearchParams(useLocation().search).get('ruleId');
  const currency = useBudget(budgetId).data?.currency ?? 'EUR';
  const canWrite = useCan(budgetId, 'transactions.write');
  const rules = useQuery({ queryKey: trackingKeys.recurring(budgetId), queryFn: () => trackingApi.recurring(budgetId) });
  const list = rules.data?.rules;
  return (
    <div className={cn(editing && 'desktop:pr-100')}>
      <FormScreen title={t('tracking.recurring.title')} back={`/budgets/${budgetId}`}>
        {rules.isPending ? <Loading /> : null}
        {rules.error && !list ? (
          <>
            <ErrorBanner message={errorMessage(t, rules.error)} />
            <Button label={t('common.retry')} loading={rules.isFetching} onClick={() => void rules.refetch()} />
          </>
        ) : null}
        {list?.length === 0 ? <EmptyNote budgetId={budgetId} text={t('tracking.recurring.empty')} /> : null}
        {list?.length ? (
          <Card className="py-2">
            <ul className="[&>li:first-child>*]:border-t-0">
              {list.map((r) => {
                const next =
                  r.active && r.nextOccurrence
                    ? t('tracking.recurring.next', { date: new Date(`${r.nextOccurrence}T12:00:00Z`).toLocaleDateString(i18n.language === 'en' ? 'en-GB' : 'fr-FR') })
                    : t('tracking.recurring.paused');
                const content = (
                  <>
                    <IconBubble icon="repeat" tone={r.active ? 'primary' : 'info'} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Text type="row" className="break-words">
                        {r.label} · {formatMinor(r.amountMinor, currency, i18n.language)}
                      </Text>
                      <Text type="detail" color="muted">
                        {[r.lineLabel, next].filter(Boolean).join(' · ')}
                      </Text>
                    </span>
                  </>
                );
                const frame = '-mx-2 flex min-h-11 items-center gap-3 rounded-sm border-t px-2 py-2';
                return (
                  <li key={r.id}>
                    {canWrite ? (
                      <PanelLink to={`${root}/edit?ruleId=${r.id}`} aria-current={(editing && open === r.id) || undefined} className={cn(frame, 'hover:bg-background-selected', editing && open === r.id && 'bg-background-selected')}>
                        {content}
                      </PanelLink>
                    ) : (
                      <span className={frame}>{content}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}
        {canWrite ? <ButtonLink panel label={t('tracking.recurring.add')} to={`${root}/edit`} /> : null}
      </FormScreen>
      <Outlet />
    </div>
  );
}
