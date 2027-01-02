import type { ComponentType } from 'react';
import { Navigate, Outlet, type RouteObject, ScrollRestoration, useLocation } from 'react-router';

import { useAuth } from '@/auth/auth-store';
import { requestedAddress } from '@/auth/requested-address';
import { Loading } from '@/components/loading';
import { ConnectionNeeded, CrashScreen, NotFound } from '@/components/screens';
import { PlainShell } from '@/layout/app-shell';
import { UnsavedGuard } from '@/layout/unsaved-guard';

type Screen = () => Promise<{ default: ComponentType }>;
/** Each screen is its own file, loaded when first opened. */
const page = (path: string, load: Screen, children?: RouteObject[]): RouteObject => ({
  path,
  lazy: async () => ({ Component: (await load()).default }),
  children,
});
/** A page at `path`, kept in place under the details whose addresses are not below its own. */
const beside = (load: Screen, path: string, details: RouteObject[]): RouteObject => ({
  lazy: async () => ({ Component: (await load()).default }),
  children: [{ path, element: null }, ...details],
});

/** Nothing is drawn before we know whether someone is signed in. */
function Root() {
  const { status, retry } = useAuth();
  if (status === 'booting') return <Loading />;
  if (status === 'unreachable') return <ConnectionNeeded onRetry={retry} />;
  return (
    <>
      <ScrollRestoration />
      <UnsavedGuard />
      <Outlet />
    </>
  );
}

function SignedIn() {
  const { status, endReason } = useAuth();
  const location = useLocation();
  if (status === 'pendingDeletion') return <Navigate to="/pending-deletion" replace />;
  if (status === 'signedOut') {
    // Not after a chosen sign-out: the next person may be someone else.
    if (endReason !== 'logout') requestedAddress.keep(location.pathname + location.search);
    return <Navigate to="/welcome" replace />;
  }
  return <Outlet />;
}

function SignedOut() {
  const { status } = useAuth();
  if (status === 'signedOut') return <Outlet />;
  return <Navigate to={requestedAddress.peek() ?? '/'} replace />;
}

function PendingDeletionOnly() {
  const { status } = useAuth();
  return status === 'pendingDeletion' ? <Outlet /> : <Navigate to="/" replace />;
}

const Plain = () => (
  <PlainShell>
    <Outlet />
  </PlainShell>
);

/** One entry per address of contracts/parity.md. */
export const routes: RouteObject[] = [
  {
    Component: Root,
    ErrorBoundary: CrashScreen,
    HydrateFallback: Loading,
    children: [
      {
        Component: Plain,
        children: [
          {
            Component: SignedOut,
            children: [
              page('welcome', () => import('@/routes/auth/welcome')),
              page('login', () => import('@/routes/auth/login')),
              page('sign-up', () => import('@/routes/auth/sign-up')),
              page('forgot-password', () => import('@/routes/auth/forgot-password')),
              page('link-account', () => import('@/routes/auth/link-account')),
            ],
          },
          page('l/confirm', () => import('@/routes/l/confirm')),
          page('l/reset', () => import('@/routes/l/reset')),
          page('l/link', () => import('@/routes/l/link')),
          page('l/cancel-deletion', () => import('@/routes/l/cancel-deletion')),
          page('i/:code', () => import('@/routes/i/$code')),
          { Component: PendingDeletionOnly, children: [page('pending-deletion', () => import('@/routes/pending-deletion'))] },
          {
            Component: SignedIn,
            children: [
              page('/', () => import('@/routes/home')),
              page('onboarding/choose', () => import('@/routes/onboarding/choose')),
              page('onboarding/join-code', () => import('@/routes/onboarding/join-code')),
              page('budgets/new', () => import('@/routes/budgets/new')),
              page('budgets/picker', () => import('@/routes/budgets/picker')),
              page('settings', () => import('@/routes/settings/index')),
              page('settings/sessions', () => import('@/routes/settings/sessions')),
              page('settings/profile', () => import('@/routes/settings/profile')),
              page('settings/export', () => import('@/routes/settings/export')),
              page('settings/delete-account', () => import('@/routes/settings/delete-account')),
            ],
          },
          { path: '*', Component: NotFound },
        ],
      },
      {
        Component: SignedIn,
        children: [
          page('budgets/:budgetId', () => import('@/routes/budgets/$budgetId/layout'), [
            page('', () => import('@/routes/budgets/$budgetId/index'), [
              page('menu', () => import('@/routes/budgets/$budgetId/menu')),
              page('breakdown', () => import('@/routes/budgets/$budgetId/breakdown')),
            ]),
            page('months', () => import('@/routes/budgets/$budgetId/months/index'), [page('new', () => import('@/routes/budgets/$budgetId/months/new'))]),
            page('months/categories', () => import('@/routes/budgets/$budgetId/months/categories')),
            page('months/templates', () => import('@/routes/budgets/$budgetId/months/templates')),
            page('months/import', () => import('@/routes/budgets/$budgetId/months/import/index')),
            page('months/import/preview', () => import('@/routes/budgets/$budgetId/months/import/preview')),
            page('months/:monthStart', () => import('@/routes/budgets/$budgetId/months/$monthStart/index'), [page('line', () => import('@/routes/budgets/$budgetId/months/$monthStart/line'))]),
            page('months/:monthStart/history', () => import('@/routes/budgets/$budgetId/months/$monthStart/history')),
            page('months/:monthStart/income', () => import('@/routes/budgets/$budgetId/months/$monthStart/income')),
            page('months/:monthStart/review', () => import('@/routes/budgets/$budgetId/months/$monthStart/review')),
            // The page stays as it was while a detail opens beside it, at its own address.
            beside(() => import('@/routes/budgets/$budgetId/months/$monthStart/tracking'), 'months/:monthStart/tracking', [
              page('months/:monthStart/envelope/:lineId', () => import('@/routes/budgets/$budgetId/months/$monthStart/envelope/$lineId')),
            ]),
            beside(() => import('@/routes/budgets/$budgetId/months/$monthStart/transactions'), 'months/:monthStart/transactions', [
              page('transactions/:txnId', () => import('@/routes/budgets/$budgetId/transactions/$txnId')),
            ]),
            page('transactions/new', () => import('@/routes/budgets/$budgetId/transactions/new')),
            page('transactions/pending', () => import('@/routes/budgets/$budgetId/transactions/pending')),
            page('transactions/import', () => import('@/routes/budgets/$budgetId/transactions/import/index')),
            page('transactions/import/review', () => import('@/routes/budgets/$budgetId/transactions/import/review')),
            page('recurring', () => import('@/routes/budgets/$budgetId/recurring/index'), [page('edit', () => import('@/routes/budgets/$budgetId/recurring/edit'))]),
            page('goals', () => import('@/routes/budgets/$budgetId/goals/index'), [page('edit', () => import('@/routes/budgets/$budgetId/goals/edit'))]),
            page('goals/history', () => import('@/routes/budgets/$budgetId/goals/history')),
            page('income', () => import('@/routes/budgets/$budgetId/income')),
            page('mascot', () => import('@/routes/budgets/$budgetId/mascot')),
            page('members', () => import('@/routes/budgets/$budgetId/members/index'), [
              page('invite', () => import('@/routes/budgets/$budgetId/members/invite')),
              page(':membershipId', () => import('@/routes/budgets/$budgetId/members/$membershipId')),
            ]),
            page('members/history', () => import('@/routes/budgets/$budgetId/members/history')),
            page('settings', () => import('@/routes/budgets/$budgetId/settings/index')),
            page('settings/delete', () => import('@/routes/budgets/$budgetId/settings/delete')),
            page('share', () => import('@/routes/budgets/$budgetId/share')),
            { path: '*', Component: NotFound },
          ]),
        ],
      },
    ],
  },
];
