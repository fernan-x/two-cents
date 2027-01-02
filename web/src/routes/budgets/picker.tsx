import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { IconLabel } from '@/components/ui';
import { budgetsApi } from '@/features/budgets/api';
import { Card, SectionTitle } from '@/features/budgets/components';
import { formatDate } from '@/features/budgets/format';
import { budgetKeys } from '@/features/budgets/query-keys';
import { roleLabel } from '@/features/budgets/role-label';
import { cn } from '@/lib/cn';

/** Switch budgets in two taps, plus "Récemment supprimés" for the owner. */
export default function BudgetPicker() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const current = useSearchParams()[0].get('current');
  const mine = useQuery({ queryKey: budgetKeys.mine, queryFn: budgetsApi.mine });

  const restore = useMutation({
    mutationFn: budgetsApi.restore,
    onSuccess: async (budget) => {
      queryClient.setQueryData(budgetKeys.detail(budget.id), budget);
      await queryClient.invalidateQueries({ queryKey: budgetKeys.mine });
      void navigate(`/budgets/${budget.id}`);
    },
  });
  const error = restore.error ?? mine.error;

  return (
    <FormScreen title={t('budgets.picker.title')} back="/">
      {mine.isPending ? <Loading /> : null}
      <ul className="flex flex-col gap-2 empty:hidden">
        {mine.data?.budgets.map((b) => {
          const active = b.id === current;
          return (
            <li key={b.id}>
              <Link
                to={`/budgets/${b.id}`}
                aria-current={active ? 'true' : undefined}
                className={cn('flex min-h-15 items-center gap-2 rounded-md border-2 bg-background-element p-4 hover:bg-background-selected', active ? 'border-primary' : 'border-transparent')}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Text type="smallBold">{b.name}</Text>
                  <Text type="small" color="muted">
                    {roleLabel(t, b.myRole)} · {t('budgets.picker.people', { count: b.memberCount })}
                  </Text>
                </span>
                {active ? <IconLabel icon="check" label={t('budgets.picker.active')} color="primary" /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <ButtonLink label={t('budgets.picker.create')} variant="secondary" to="/budgets/new" />
      <ButtonLink label={t('budgets.picker.join')} variant="link" to="/onboarding/join-code" />

      {mine.data && mine.data.recentlyDeleted.length > 0 ? (
        <>
          <SectionTitle>{t('budgets.picker.recentlyDeleted')}</SectionTitle>
          {mine.data.recentlyDeleted.map((d) => (
            <Card key={d.id}>
              <Text type="smallBold">{d.name}</Text>
              <Text type="small" color="muted">
                {t('budgets.picker.deletedOn', { date: formatDate(d.deletedAt, i18n.language), until: formatDate(d.purgeAt, i18n.language) })}
              </Text>
              <Button label={t('budgets.picker.restore')} variant="secondary" loading={restore.isPending && restore.variables === d.id} onClick={() => restore.mutate(d.id)} />
            </Card>
          ))}
        </>
      ) : null}
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
    </FormScreen>
  );
}
