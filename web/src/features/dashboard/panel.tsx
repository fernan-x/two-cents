import { type ReactNode, useCallback } from 'react';
import { Link, type LinkProps, useLocation, useNavigate, useOutletContext } from 'react-router';

import type { DashboardData } from './use-dashboard';

/** What the dashboard gives to the panels opened over it. */
export interface DashboardOutlet {
  budgetId: string;
  monthStart: string;
  currentStart: string;
  dashboard: DashboardData;
}
export const useDashboardOutlet = () => useOutletContext<DashboardOutlet>();

const OPENED_HERE = { panel: true };

/** Opens a panel over the page, which does not scroll. */
export function PanelLink({ children, ...props }: Omit<LinkProps, 'state' | 'preventScrollReset'> & { children: ReactNode }) {
  return (
    <Link {...props} state={OPENED_HERE} preventScrollReset>
      {children}
    </Link>
  );
}

/** Closing goes back to the page behind, or to the dashboard when the panel's address was opened directly. */
export function useClosePanel(): () => void {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { budgetId, monthStart, currentStart } = useDashboardOutlet();
  return useCallback(() => {
    if ((state as typeof OPENED_HERE | null)?.panel) void navigate(-1);
    else void navigate(`/budgets/${budgetId}${monthStart === currentStart ? '' : `?month=${monthStart}`}`, { replace: true, preventScrollReset: true });
  }, [navigate, state, budgetId, monthStart, currentStart]);
}
