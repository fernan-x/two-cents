import { type ReactNode, useCallback } from 'react';
import { Link, type LinkProps, useLocation, useNavigate, useOutletContext } from 'react-router';

import { OPENED_HERE } from '@/lib/panel-state';

import type { DashboardData } from './use-dashboard';

/** What the dashboard gives to the panels opened over it. */
export interface DashboardOutlet {
  budgetId: string;
  monthStart: string;
  currentStart: string;
  dashboard: DashboardData;
}
export const useDashboardOutlet = () => useOutletContext<DashboardOutlet>();

/** Opens a panel over the page, which does not scroll. */
export function PanelLink({ children, ...props }: Omit<LinkProps, 'state' | 'preventScrollReset'> & { children: ReactNode }) {
  return (
    <Link {...props} state={OPENED_HERE} preventScrollReset>
      {children}
    </Link>
  );
}

/** Closing goes back to the page behind, or to `parent` when the panel's address was opened directly. */
export function useClose(parent: string): () => void {
  const navigate = useNavigate();
  const { state } = useLocation();
  return useCallback(() => {
    if ((state as typeof OPENED_HERE | null)?.panel) void navigate(-1);
    else void navigate(parent, { replace: true, preventScrollReset: true });
  }, [navigate, state, parent]);
}

export function useClosePanel(): () => void {
  const { budgetId, monthStart, currentStart } = useDashboardOutlet();
  return useClose(`/budgets/${budgetId}${monthStart === currentStart ? '' : `?month=${monthStart}`}`);
}
