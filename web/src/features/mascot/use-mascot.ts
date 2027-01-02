import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { habitsApi } from '@/features/habits/api';
import { habitsKeys } from '@/features/habits/query-keys';

/** The household's dog where it only decorates; null when I turned it off (spec 006 FR-023). Never polls. */
export function useMascot(budgetId: string) {
  const { data } = useQuery({ queryKey: habitsKeys.view(budgetId), queryFn: () => habitsApi.view(budgetId), staleTime: Infinity });
  return data?.preferences.mascot ? data.mascot : null;
}

/** Its name, or a neutral one until the household chose it. */
export function useDogName(name: string | null | undefined): string {
  const { t } = useTranslation();
  return name ?? t('mascot.unnamed');
}
