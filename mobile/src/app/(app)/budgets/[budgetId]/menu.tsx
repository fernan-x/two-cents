import { useQueryClient } from '@tanstack/react-query';
import type { DashboardResponse } from '@two-cents/shared/contracts';
import { useLocalSearchParams } from 'expo-router';

import { FormScreen } from '@/components/form';
import { HeaderMenu } from '@/features/dashboard/header-menu';
import { dashboardKeys } from '@/features/dashboard/query-keys';

/** The home screen's menu, as a sheet. */
export default function MenuSheet() {
  const client = useQueryClient();
  const { budgetId, month } = useLocalSearchParams<{ budgetId: string; month: string }>();
  const hasPlan = client.getQueryData<DashboardResponse>(dashboardKeys.month(budgetId, month))?.state === 'ready';
  return (
    <FormScreen>
      <HeaderMenu budgetId={budgetId} monthStart={month} hasPlan={hasPlan} />
    </FormScreen>
  );
}
