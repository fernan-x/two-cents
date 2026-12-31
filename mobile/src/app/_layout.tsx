import '@/i18n';

import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
  useFonts,
} from '@expo-google-fonts/geist';
import { QueryClient, useIsRestoring } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setRefresher, setSessionEndedHandler } from '@/auth/api-client';
import { AuthProvider, useAuth } from '@/auth/auth-store';
import { renewSession, startSession } from '@/auth/bootstrap';
import { ConnectionNeeded } from '@/auth/connection-needed';
import { Colors } from '@/constants/theme';
import { registerTrackingMutations } from '@/features/tracking/mutations';
import { appPersistOptions, SAVED_QUERY_MAX_AGE } from '@/features/tracking/persist';
import { setTrackingClient } from '@/features/tracking/client';
import { LockScreen } from '@/lock/lock-screen';
import { useAppLock } from '@/lock/use-app-lock';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const auth = useAuth();
  const [fontsLoaded, fontError] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold });
  const fontsReady = fontsLoaded || fontError != null;
  // The saved cache is read first, so the first frame already has figures (spec 005 R5).
  const restoring = useIsRestoring();
  const [boot, setBoot] = useState<'starting' | 'ready' | 'unreachable'>('starting');
  useAppLock();

  const start = () =>
    startSession({
      signedIn: (me, { locked }) => {
        auth.dispatch({ type: 'signedIn', me });
        if (locked) auth.lock();
        setBoot('ready');
      },
      updated: auth.setMe,
      signedOut: () => {
        auth.dispatch({ type: 'signedOut' });
        setBoot('ready');
      },
      ended: (reason) => void auth.signOutLocally(reason ?? 'expired').then(() => setBoot('ready')),
      unreachable: () => setBoot('unreachable'),
    });

  useEffect(() => {
    setSessionEndedHandler((reason) => void auth.signOutLocally(reason ?? 'expired'));
    setRefresher(() => renewSession((reason) => auth.signOutLocally(reason)));
    void start();
    // Runs once at startup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = boot !== 'starting' && !restoring && fontsReady;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (boot === 'unreachable') return <ConnectionNeeded onRetry={start} />;

  const signedIn = auth.status === 'signedIn' || auth.status === 'locked';
  const locked = auth.status === 'locked';
  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={locked}>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={auth.status === 'pendingDeletion'}>
        <Stack.Screen name="pending-deletion" />
      </Stack.Protected>
      <Stack.Protected guard={auth.status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="l" options={{ presentation: 'modal' }} />
      {/* Invitation links work signed in or out (FR-015). */}
      <Stack.Screen name="i/[code]" />
    </Stack>
      </View>
      {locked ? <LockScreen /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

const queryClient = new QueryClient({
  defaultOptions: {
    // Kept in memory as long as they are saved: a query dropped from memory is dropped from the saved cache.
    queries: { retry: 1, staleTime: 30_000, gcTime: SAVED_QUERY_MAX_AGE },
  },
});
// Spec 004 research R3: the writes queued offline must know how to run before they are restored.
registerTrackingMutations(queryClient);
setTrackingClient(queryClient);
const persistOptions = appPersistOptions();

const navLight = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: Colors.light.primary, background: Colors.light.background, card: Colors.light.background, text: Colors.light.text, border: Colors.light.border },
};
const navDark = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, primary: Colors.dark.primary, background: Colors.dark.background, card: Colors.dark.background, text: Colors.dark.text, border: Colors.dark.border },
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? navDark : navLight}>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={persistOptions}
          onSuccess={() => void queryClient.resumePausedMutations()}>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </PersistQueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
