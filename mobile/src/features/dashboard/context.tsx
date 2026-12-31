import { useQuery } from '@tanstack/react-query';
import type { Dashboard, MonthDetail } from '@two-cents/shared/contracts';
import type { Figure } from '@two-cents/shared/domain';
import { type Href, useRouter } from 'expo-router';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { formatMinor } from '@/features/budgets/format';
import { useBudget } from '@/features/budgets/use-can';
import { planningApi } from '@/features/planning/api';
import { planningKeys } from '@/features/planning/query-keys';

/** Names of the people and categories of a budget, for every dashboard screen. */
export function useNames(budgetId: string, month?: MonthDetail) {
  const { t } = useTranslation();
  const members = useBudget(budgetId).data?.members;
  const categories = useQuery({ queryKey: planningKeys.categories(budgetId), queryFn: () => planningApi.categories(budgetId) }).data?.categories;
  return useMemo(
    () => ({
      nameOf: (membershipId: string) =>
        members?.find((m) => m.membershipId === membershipId)?.displayName ??
        month?.members.find((m) => m.membershipId === membershipId)?.displayName ??
        t('budgets.anonymousFormerMember'),
      isMe: (membershipId: string) => !!members?.find((m) => m.membershipId === membershipId)?.isMe,
      categoryName: (id: string) => {
        const c = categories?.find((x) => x.id === id);
        return c?.name ?? (c?.systemKey ? t(`planning.categories.${c.systemKey}`) : t('planning.categories.other'));
      },
    }),
    [members, month, categories, t],
  );
}
export type Names = ReturnType<typeof useNames>;

interface DashValue extends Names {
  budgetId: string;
  d: Dashboard;
  /** The member whose view is shown; null = "Us". */
  who: string | null;
  canWrite: boolean;
  online: boolean;
  /** "Essence" for a line of the plan. */
  lineName: (lineId: string) => string;
  /** A section that only exists for the household says so in a member's view (FR-003). */
  householdTitle: (title: string) => string;
  money: (minor: string) => string;
  /** Opens a screen under this budget: `/months/…`. */
  open: (path: string) => void;
  /** Opens the month's own screens: `/tracking`. */
  openMonth: (path?: string) => void;
  openTransaction: (id: string) => void;
  openFigure: (figure: Figure) => void;
}

const DashContext = createContext<DashValue | null>(null);

export function DashProvider({
  children,
  budgetId,
  d,
  who,
  month,
  canWrite,
  online,
}: Pick<DashValue, 'budgetId' | 'd' | 'who' | 'canWrite' | 'online'> & { month: MonthDetail | undefined; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const names = useNames(budgetId, month);
  const value = useMemo<DashValue>(() => {
    const open = (path: string) => router.push(`/budgets/${budgetId}${path}` as Href);
    const { monthStart, currency } = d;
    return {
      ...names,
      budgetId,
      d,
      who,
      canWrite,
      online,
      lineName: (id) => d.envelopes.find((e) => e.lineId === id)?.label ?? month?.lines.find((l) => l.id === id)?.label ?? '',
      householdTitle: (title) => (who === null ? title : t('dashboard.view.householdOnly', { title })),
      money: (minor) => formatMinor(minor, currency, i18n.language),
      open,
      openMonth: (path = '') => open(`/months/${monthStart}${path}`),
      openTransaction: (id) => open(`/transactions/${id}?monthStart=${monthStart}`),
      openFigure: (figure) => open(`/breakdown?month=${monthStart}&figure=${encodeURIComponent(JSON.stringify(figure))}`),
    };
  }, [names, budgetId, d, who, canWrite, online, month, router, t, i18n.language]);
  return <DashContext.Provider value={value}>{children}</DashContext.Provider>;
}

export function useDash(): DashValue {
  const value = useContext(DashContext);
  if (!value) throw new Error('useDash must be used inside <DashProvider>');
  return value;
}
