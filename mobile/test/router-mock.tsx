import { type ReactNode, useSyncExternalStore } from 'react';

/** A small `expo-router` for screen tests: params that `setParams` changes, and recorded navigation. */
type Params = Record<string, string | undefined>;
let params: Params = {};
let focused = false;
const listeners = new Set<() => void>();

const setParams = (next: Params) => {
  params = { ...params, ...next };
  listeners.forEach((l) => l());
};
export const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), setParams };

export function resetRouter(next: Params, isFocused = false) {
  params = next;
  focused = isFocused;
  for (const fn of [router.push, router.replace, router.back, router.dismissTo]) fn.mockReset();
}

export const useRouter = () => router;
export const useIsFocused = () => focused;
export const useFocusEffect = () => undefined;
export const useLocalSearchParams = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => params,
  );
export const Stack = {
  Screen: ({ options }: { options?: { headerRight?: () => ReactNode } }) => <>{options?.headerRight?.()}</>,
};
