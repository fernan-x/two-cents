import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { Me, WebAuthResult } from '@two-cents/shared/contracts';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { AuthContext, type AuthContextValue, AuthProvider, type AuthState } from '@/auth/auth-store';
import { DialogsProvider } from '@/components/dialogs';
import i18n from '@/i18n';
import { queryClient } from '@/query-client';
import { routes } from '@/router';

import { me } from './fixtures';

type Answer = { status?: number; body?: unknown; headers?: Record<string, string> };
/** "GET /v1/me" → its answer. A missing one is a failed connection. */
export type Api = Record<string, Answer | ((body: unknown) => Answer)>;

/** Replaces the network; answers what was asked, in order. */
export function fakeApi(api: Api): { calls: { route: string; body: unknown }[] } {
  const calls: { route: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      const route = `${init?.method ?? 'GET'} ${url.replace(/^https?:\/\/[^/]+/, '')}`;
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ route, body });
      const found = api[route];
      if (!found) throw new TypeError(`Failed to fetch ${route}`);
      const answer = typeof found === 'function' ? found(body) : found;
      const status = answer.status ?? 200;
      return new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), { status, headers: { 'Content-Type': 'application/json', ...answer.headers } });
    }),
  );
  return { calls };
}
export const refused = (status: number, code: string, details: object = {}): Answer => ({ status, body: { error: code, ...details } });

export const signedInAs = (member: Me = me): WebAuthResult => ({ me: member, tokens: { accessToken: 'token', accessTokenExpiresAt: '2030-01-01T00:00:00.000Z' } }) as WebAuthResult;

function show(address: string, wrap: (children: React.ReactNode) => React.ReactNode) {
  void i18n.changeLanguage('fr');
  queryClient.clear();
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  render(<QueryClientProvider client={queryClient}>{wrap(<DialogsProvider><RouterProvider router={router} /></DialogsProvider>)}</QueryClientProvider>);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { router, at };
}

/** The whole app with its real session code. */
export const showApp = (address: string) => show(address, (children) => <AuthProvider>{children}</AuthProvider>);

/** The whole app with a fixed session. */
export function showAs(state: Partial<AuthState>, address: string) {
  const value: AuthContextValue = {
    status: 'signedIn',
    me,
    endReason: null,
    acceptAuthResult: vi.fn(),
    setMe: vi.fn(),
    signOut: vi.fn(),
    forgetSession: vi.fn(),
    clearEndReason: vi.fn(),
    retry: vi.fn(),
    ...state,
  };
  return { ...show(address, (children) => <AuthContext.Provider value={value}>{children}</AuthContext.Provider>), auth: value };
}
