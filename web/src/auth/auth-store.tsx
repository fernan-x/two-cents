import type { Me, SessionEndReason, WebAuthResult } from '@two-cents/shared/contracts';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';

import { queryClient } from '@/query-client';
import { appState } from '@/storage/app-state';
import { outbox } from '@/storage/outbox';
import { restoreSavedQueries } from '@/storage/saved-queries';

import { acceptAuthResult, connectSession, forgetSession, signOut, startSession } from './session';

export type AuthStatus = 'booting' | 'signedOut' | 'signedIn' | 'pendingDeletion' | 'unreachable';

export interface AuthState {
  status: AuthStatus;
  me: Me | null;
  /** Why the user was signed out, shown once on the sign-in screen. */
  endReason: SessionEndReason | null;
}

export type AuthAction =
  | { type: 'signedIn'; me: Me }
  | { type: 'meUpdated'; me: Me }
  | { type: 'signedOut'; reason?: SessionEndReason }
  | { type: 'unreachable' }
  | { type: 'endReasonShown' };

export const initialAuthState: AuthState = { status: 'booting', me: null, endReason: null };

const statusFor = (me: Me): AuthStatus => (me.status === 'pending_deletion' ? 'pendingDeletion' : 'signedIn');

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'signedIn':
      return { status: statusFor(action.me), me: action.me, endReason: null };
    case 'meUpdated':
      return state.me ? { ...state, me: action.me, status: statusFor(action.me) } : state;
    case 'signedOut':
      return { status: 'signedOut', me: null, endReason: action.reason ?? null };
    case 'unreachable':
      return { ...state, status: 'unreachable' };
    case 'endReasonShown':
      return { ...state, endReason: null };
  }
}

export interface AuthContextValue extends AuthState {
  /** Stores the session after sign-up / sign-in / link. */
  acceptAuthResult(result: WebAuthResult): Promise<void>;
  setMe(me: Me): void;
  /** Ends the session everywhere in this browser, online or not. */
  signOut(): Promise<void>;
  /** The server already ended every session. */
  forgetSession(reason: SessionEndReason): Promise<void>;
  clearEndReason(): void;
  retry(): Promise<void>;
}

// Exported for tests, which provide a fixed state.
export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);

  useEffect(() => {
    let current: Me | null = null;
    const disconnect = connectSession({
      signedIn: async (me) => {
        // Signed in as someone else from another tab: nothing of the previous member stays.
        if (current && current.id !== me.id) queryClient.clear();
        current = me;
        // Saved figures first, so the home screen opens with them.
        await restoreSavedQueries(queryClient);
        // Signed out, or a fresher profile arrived, while reading.
        if (current?.id !== me.id) return;
        outbox.setUser(me.id);
        await outbox.refresh().catch(() => undefined);
        if (current?.id === me.id) dispatch({ type: 'signedIn', me: current });
      },
      updated: (me) => {
        current = me;
        dispatch({ type: 'meUpdated', me });
      },
      signedOut: (reason) => {
        current = null;
        outbox.setUser(null);
        queryClient.clear();
        dispatch({ type: 'signedOut', reason });
      },
      unreachable: () => dispatch({ type: 'unreachable' }),
    });
    void startSession();
    // A page brought back by the Back button has its old content in memory: start again instead.
    const restored = (e: PageTransitionEvent) => e.persisted && window.location.reload();
    window.addEventListener('pageshow', restored);
    return () => {
      window.removeEventListener('pageshow', restored);
      disconnect();
    };
  }, []);

  const setMe = useCallback((me: Me) => {
    void appState.setMe(me).catch(() => undefined);
    dispatch({ type: 'meUpdated', me });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      acceptAuthResult,
      setMe,
      signOut,
      forgetSession,
      clearEndReason: () => dispatch({ type: 'endReasonShown' }),
      retry: startSession,
    }),
    [state, setMe],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
